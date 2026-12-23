import { Router } from 'express';
import crypto from 'node:crypto';
import { requireAuth } from '../auth.js';
import { db, nextId, serializeOrder, updateOrderTotalPrice } from '../store.js';
import type { Address, Order, OrderItem, OrderStatus } from '../types.js';

export const ordersRouter = Router();

const VALID_STATUSES: OrderStatus[] = [
  'awaiting_payment',
  'paid',
  'shipping',
  'delivered',
  'cancelled',
  'returned',
];

// GET /api/orders/orders/
ordersRouter.get('/orders', requireAuth, (req, res) => {
  const orders = Array.from(db.orders.values())
    .filter((o) => o.buyer === req.user!.id)
    .sort((a, b) => b.created.localeCompare(a.created))
    .map(serializeOrder);
  res.json(orders);
});

// GET /api/orders/orders/:id/
ordersRouter.get('/orders/:id', requireAuth, (req, res) => {
  const order = db.orders.get(Number(req.params.id));
  if (!order || order.buyer !== req.user!.id) {
    res.status(404).json({ detail: 'Not found.' });
    return;
  }
  res.json(serializeOrder(order));
});

// POST /api/orders/orders/
ordersRouter.post('/orders', requireAuth, (req, res) => {
  const itemsData = Array.isArray(req.body?.items) ? req.body.items : [];
  if (itemsData.length === 0) {
    res.status(400).json({ items: ['At least one order item is required.'] });
    return;
  }

  for (const item of itemsData) {
    if (item?.price !== undefined && item?.price !== null && item?.price !== 0) {
      res.status(400).json({ error: 'You should not enter price!' });
      return;
    }
    const productId = Number(item?.product);
    if (!db.products.has(productId)) {
      res.status(400).json({ error: `Product with id ${item?.product} does not exist!` });
      return;
    }
  }

  let addressId: number | null = null;
  if (req.body?.address && typeof req.body.address === 'object') {
    const a = req.body.address;
    const now = new Date().toISOString();
    const addr: Address = {
      id: nextId('addresses'),
      custom_user: req.user!.id,
      province: String(a.province ?? ''),
      city: String(a.city ?? ''),
      postal_code: String(a.postal_code ?? ''),
      address: String(a.address ?? ''),
      created_at: now,
      updated_at: now,
    };
    db.addresses.set(addr.id, addr);
    addressId = addr.id;
  } else if (typeof req.body?.address === 'number') {
    const addr = db.addresses.get(req.body.address);
    if (!addr || addr.custom_user !== req.user!.id) {
      res.status(400).json({ error: 'Address not found' });
      return;
    }
    addressId = addr.id;
  }

  const now = new Date().toISOString();
  const order: Order = {
    id: nextId('orders'),
    buyer: req.user!.id,
    address: addressId,
    first_name: String(req.body?.first_name ?? req.user!.first_name),
    last_name: String(req.body?.last_name ?? req.user!.last_name),
    phone: String(req.body?.phone ?? req.user!.phone),
    created: now,
    updated: now,
    status: 'awaiting_payment',
    total_price: 0,
  };
  db.orders.set(order.id, order);

  for (const item of itemsData) {
    const product = db.products.get(Number(item.product))!;
    const unitPrice = product.offer && product.offer_price ? product.offer_price : product.price;
    const orderItem: OrderItem = {
      id: nextId('orderItems'),
      order: order.id,
      product: product.id,
      price: unitPrice,
      quantity: Math.max(1, Math.floor(Number(item.quantity ?? 1))),
    };
    db.orderItems.set(orderItem.id, orderItem);
  }
  updateOrderTotalPrice(order.id);

  res.status(201).json(serializeOrder(order));
});

// PUT/PATCH /api/orders/orders/:id/
function handleOrderUpdate(
  req: Parameters<Parameters<typeof ordersRouter.put>[1]>[0],
  res: Parameters<Parameters<typeof ordersRouter.put>[1]>[1],
) {
  const order = db.orders.get(Number(req.params.id));
  if (!order || order.buyer !== req.user!.id) {
    res.status(404).json({ detail: 'Not found.' });
    return;
  }

  if (order.status !== 'awaiting_payment') {
    res.status(400).json({ error: 'مبلغ سفارش پرداخت شده و قابل تغییر نیست.' });
    return;
  }

  if (req.body?.status !== undefined) {
    const statusVal = String(req.body.status) as OrderStatus;
    if (!VALID_STATUSES.includes(statusVal)) {
      res.status(400).json({ status: ['Invalid status choice.'] });
      return;
    }
    order.status = statusVal;
  }
  if (req.body?.first_name !== undefined) order.first_name = String(req.body.first_name);
  if (req.body?.last_name !== undefined) order.last_name = String(req.body.last_name);
  if (req.body?.phone !== undefined) order.phone = String(req.body.phone);
  order.updated = new Date().toISOString();

  res.json(serializeOrder(order));
}

ordersRouter.put('/orders/:id', requireAuth, handleOrderUpdate);
ordersRouter.patch('/orders/:id', requireAuth, handleOrderUpdate);

// DELETE /api/orders/orders/:id/
ordersRouter.delete('/orders/:id', requireAuth, (req, res) => {
  const order = db.orders.get(Number(req.params.id));
  if (!order) {
    res.status(404).json({ detail: 'Not found.' });
    return;
  }
  if (order.buyer !== req.user!.id) {
    res.status(403).json({ error: 'You are not authorized to delete this order.' });
    return;
  }
  for (const [itemId, item] of db.orderItems.entries()) {
    if (item.order === order.id) db.orderItems.delete(itemId);
  }
  db.orders.delete(order.id);
  res.status(204).send();
});

// POST /api/orders/payment/request/ — simulated ZarinPal sandbox payment request
ordersRouter.post('/payment/request', requireAuth, (req, res) => {
  const orderId = Number(req.body?.order_id);
  const order = db.orders.get(orderId);
  if (!order || order.buyer !== req.user!.id) {
    res.status(404).json({ error: 'Order not found' });
    return;
  }
  if (order.status !== 'awaiting_payment') {
    res.status(400).json({ error: 'Order is not awaiting payment' });
    return;
  }

  const authority = `SIM-${crypto.randomUUID()}`;
  db.payments.set(authority, {
    authority,
    order_id: order.id,
    amount: order.total_price,
    user_id: req.user!.id,
    created_at: new Date().toISOString(),
  });

  const baseUrl = `${req.protocol}://${req.get('host') ?? 'localhost:3000'}`;
  res.status(200).json({
    simulated: true,
    authority,
    amount: order.total_price,
    startpay_url: `${baseUrl}/api/orders/payment/verify/?order_id=${order.id}&Authority=${authority}`,
  });
});

// GET /api/orders/payment/verify/ — verifies simulated sandbox payment and decrements inventory
ordersRouter.get('/payment/verify', requireAuth, (req, res) => {
  const orderId = Number(req.query.order_id);
  const authority = String(req.query.Authority ?? '');

  const order = db.orders.get(orderId);
  if (!order || order.buyer !== req.user!.id) {
    res.status(404).json({ error: 'Order not found' });
    return;
  }

  const payment = db.payments.get(authority);
  if (!payment || payment.order_id !== order.id || payment.user_id !== req.user!.id) {
    res.status(400).json({ error: 'Payment verification failed' });
    return;
  }

  order.status = 'paid';
  order.updated = new Date().toISOString();

  const items = Array.from(db.orderItems.values()).filter((i) => i.order === order.id);
  for (const item of items) {
    const product = db.products.get(item.product);
    if (product) {
      product.inventory = Math.max(0, product.inventory - item.quantity);
      product.sold_count += item.quantity;
      product.updated_at = new Date().toISOString();
    }
  }
  db.payments.delete(authority);

  res.status(200).json({
    message: 'Payment successful',
    RefID: crypto.randomInt(10000000, 99999999),
    order_id: order.id,
    status: order.status,
  });
});
