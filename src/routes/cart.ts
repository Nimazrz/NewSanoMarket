import { Router } from 'express';
import { db, nextId, updateOrderTotalPrice } from '../store.js';
import type { CartMap, Order, OrderItem } from '../types.js';

export const cartRouter = Router();

function getCart(session: { cart?: CartMap }): CartMap {
  if (!session.cart) {
    session.cart = {};
  }
  return session.cart;
}

function getCartTotalPrice(cart: CartMap): number {
  return Object.values(cart).reduce((sum, item) => sum + (item.price || 0) * item.quantity, 0);
}

// GET /api/cart/cart/
cartRouter.get('/cart', (req, res) => {
  const cart = getCart(req.session);
  const items = Object.entries(cart).map(([productIdStr, entry]) => {
    const productId = Number(productIdStr);
    const product = db.products.get(productId);
    const images = product
      ? Array.from(db.productImages.values()).filter((img) => img.product === product.id)
      : [];
    const image_url = images.length > 0 ? images[0].image_file : '/images/no-image.jpg';
    const currentPrice = product
      ? product.offer_price && product.offer_price > 0
        ? product.offer_price
        : product.price
      : entry.price;

    return {
      quantity: entry.quantity,
      price: entry.price,
      total: (entry.price || 0) * entry.quantity,
      product: product
        ? {
            id: product.id,
            name: product.name,
            price: currentPrice,
            image_url,
          }
        : null,
    };
  });

  res.json({
    items,
    total_price: getCartTotalPrice(cart),
  });
});

// POST /api/cart/cart/add/
cartRouter.post('/cart/add', (req, res) => {
  const productId = Number(req.body?.product_id);
  if (!Number.isInteger(productId)) {
    res.status(400).json({ product_id: ['A valid integer is required.'] });
    return;
  }

  const product = db.products.get(productId);
  if (!product) {
    res.status(404).json({ detail: 'Not found.' });
    return;
  }

  const cart = getCart(req.session);
  const key = String(product.id);
  const currentQty = cart[key]?.quantity ?? 0;

  if (currentQty >= product.inventory) {
    res.status(400).json({ message: 'به سقف موجودی محصول رسیده‌اید' });
    return;
  }

  const unitPrice = product.offer_price && product.offer_price > 0 ? product.offer_price : product.price;
  cart[key] = {
    quantity: currentQty + 1,
    price: unitPrice,
  };

  res.status(200).json(cart[key]);
});

// POST /api/cart/cart/decrease/
cartRouter.post('/cart/decrease', (req, res) => {
  const productId = Number(req.body?.product_id);
  if (!Number.isInteger(productId)) {
    res.status(400).json({ product_id: ['A valid integer is required.'] });
    return;
  }

  const product = db.products.get(productId);
  if (!product) {
    res.status(404).json({ detail: 'Not found.' });
    return;
  }

  const cart = getCart(req.session);
  const key = String(product.id);
  if (!cart[key]) {
    res.status(400).json({ error: `Product ${key} not in cart` });
    return;
  }

  if (cart[key].quantity > 1) {
    cart[key].quantity -= 1;
    res.status(200).json(cart[key]);
    return;
  }

  delete cart[key];
  res.status(200).json(null);
});

// POST /api/cart/cart/remove-item/
cartRouter.post('/cart/remove-item', (req, res) => {
  const productId = Number(req.body?.product_id);
  if (!Number.isInteger(productId)) {
    res.status(400).json({ product_id: ['A valid integer is required.'] });
    return;
  }

  const cart = getCart(req.session);
  const key = String(productId);
  if (!cart[key]) {
    res.status(400).json({ error: 'Product not in cart' });
    return;
  }

  delete cart[key];
  res.status(200).json({ message: 'Product removed' });
});

// POST /api/cart/cart/clear/
cartRouter.post('/cart/clear', (req, res) => {
  req.session.cart = {};
  res.status(200).json({ message: 'سبد خرید با موفقیت خالی شد' });
});

// POST /api/cart/cart/create-order/
cartRouter.post('/cart/create-order', (req, res) => {
  if (!req.user) {
    res.status(401).json({ error: 'User is not authenticated' });
    return;
  }

  const cart = getCart(req.session);
  const entries = Object.entries(cart);
  if (entries.length === 0) {
    res.status(400).json({ error: 'Cart is empty' });
    return;
  }

  const addressId = Number(req.body?.address_id);
  const address = db.addresses.get(addressId);
  if (!address || address.custom_user !== req.user.id) {
    res.status(400).json({ error: 'Address not found' });
    return;
  }

  // Validate all products exist before creating order
  for (const [productIdStr] of entries) {
    if (!db.products.has(Number(productIdStr))) {
      res.status(400).json({ error: `Product with id ${productIdStr} not found` });
      return;
    }
  }

  const now = new Date().toISOString();
  const order: Order = {
    id: nextId('orders'),
    buyer: req.user.id,
    address: address.id,
    first_name: String(req.body?.first_name ?? req.user.first_name),
    last_name: String(req.body?.last_name ?? req.user.last_name),
    phone: String(req.body?.phone ?? req.user.phone),
    created: now,
    updated: now,
    status: 'awaiting_payment',
    total_price: getCartTotalPrice(cart),
  };
  db.orders.set(order.id, order);

  for (const [productIdStr, item] of entries) {
    const orderItem: OrderItem = {
      id: nextId('orderItems'),
      order: order.id,
      product: Number(productIdStr),
      price: item.price,
      quantity: item.quantity,
    };
    db.orderItems.set(orderItem.id, orderItem);
  }
  updateOrderTotalPrice(order.id);
  req.session.cart = {};

  res.status(201).json({
    message: 'Order created successfully',
    order_id: order.id,
  });
});
