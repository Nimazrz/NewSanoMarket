import { Router } from 'express';
import type { NextFunction, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { requireAuth } from '../auth.js';
import {
  ORDER_STATUS_CHOICES,
  PRODUCT_CATEGORIES,
  computeOfferPrice,
  db,
  nextId,
  serializeAddress,
  serializeOrder,
  serializeProduct,
} from '../store.js';
import type { CustomUser, OrderStatus, Product, ProductCategoryKey } from '../types.js';

export const adminRouter = Router();

const VALID_STATUSES: OrderStatus[] = ORDER_STATUS_CHOICES.map((c) => c.key as OrderStatus);

function requireStaff(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ detail: 'Authentication required.' });
    return;
  }
  if (!req.user.is_staff) {
    res.status(403).json({ detail: 'Admin (staff) access required.' });
    return;
  }
  next();
}

function getBaseUrl(req: Request): string {
  return `${req.protocol}://${req.get('host') ?? 'localhost:3000'}`;
}

function isValidCategory(value: string): value is ProductCategoryKey {
  return PRODUCT_CATEGORIES.some((c) => c.key === value);
}

// Protect all /api/admin/* endpoints with auth + staff check
adminRouter.use(requireAuth, requireStaff);

// GET /api/admin/overview/
adminRouter.get('/overview', (_req, res) => {
  const paidOrders = Array.from(db.orders.values()).filter((o) => o.status === 'paid' || o.status === 'delivered' || o.status === 'shipping');
  const revenue = paidOrders.reduce((sum, o) => sum + o.total_price, 0);
  const lowStockProducts = Array.from(db.products.values()).filter((p) => p.inventory <= 5).length;

  res.json({
    counts: {
      users: db.users.size,
      products: db.products.size,
      orders: db.orders.size,
      comments: db.comments.size,
      ratings: db.productRatings.size,
      addresses: db.addresses.size,
      active_payments: db.payments.size,
    },
    metrics: {
      paid_revenue: revenue,
      paid_orders: paidOrders.length,
      low_stock_products: lowStockProducts,
    },
    categories: PRODUCT_CATEGORIES,
    order_statuses: ORDER_STATUS_CHOICES,
  });
});

// USERS
adminRouter.get('/users', (_req, res) => {
  const users = Array.from(db.users.values())
    .sort((a, b) => a.id - b.id)
    .map((u) => ({
      id: u.id,
      phone: u.phone,
      first_name: u.first_name,
      last_name: u.last_name,
      email: u.email,
      is_seller: u.is_seller,
      is_staff: u.is_staff,
      is_active: u.is_active,
      national_code: u.national_code,
      created_at: u.created_at,
    }));
  res.json(users);
});

adminRouter.post('/users', (req, res) => {
  const phone = String(req.body?.phone ?? '').trim();
  const first_name = String(req.body?.first_name ?? '').trim();
  const last_name = String(req.body?.last_name ?? '').trim();
  const password = String(req.body?.password ?? '');
  const email = req.body?.email ? String(req.body.email).trim() : null;
  const is_seller = Boolean(req.body?.is_seller);
  const is_staff = Boolean(req.body?.is_staff);
  const national_code = req.body?.national_code ? String(req.body.national_code).trim() : null;

  if (!phone || !/^\d{1,11}$/.test(phone)) {
    res.status(400).json({ error: 'Valid numeric phone (max 11 digits) is required.' });
    return;
  }
  if (!first_name || !last_name || !password) {
    res.status(400).json({ error: 'first_name, last_name, and password are required.' });
    return;
  }
  if (Array.from(db.users.values()).some((u) => u.phone === phone)) {
    res.status(400).json({ error: 'A user with this phone already exists.' });
    return;
  }

  const now = new Date().toISOString();
  const user: CustomUser = {
    id: nextId('users'),
    phone,
    first_name,
    last_name,
    email,
    password_hash: bcrypt.hashSync(password, 10),
    is_seller,
    national_code: is_seller ? national_code : null,
    is_staff,
    is_active: true,
    date_joined: now,
    last_login: now,
    created_at: now,
    updated_at: now,
  };
  db.users.set(user.id, user);
  res.status(201).json({
    id: user.id,
    phone: user.phone,
    first_name: user.first_name,
    last_name: user.last_name,
    email: user.email,
    is_seller: user.is_seller,
    is_staff: user.is_staff,
    is_active: user.is_active,
    national_code: user.national_code,
    created_at: user.created_at,
  });
});

adminRouter.patch('/users/:id', (req, res) => {
  const user = db.users.get(Number(req.params.id));
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  if (req.body?.first_name !== undefined) user.first_name = String(req.body.first_name).trim();
  if (req.body?.last_name !== undefined) user.last_name = String(req.body.last_name).trim();
  if (req.body?.is_seller !== undefined) user.is_seller = Boolean(req.body.is_seller);
  if (req.body?.is_staff !== undefined) {
    if (user.id === req.user!.id && !req.body.is_staff) {
      res.status(400).json({ error: 'Cannot remove staff access from your own account.' });
      return;
    }
    user.is_staff = Boolean(req.body.is_staff);
  }
  if (req.body?.is_active !== undefined) {
    if (user.id === req.user!.id && !req.body.is_active) {
      res.status(400).json({ error: 'Cannot deactivate your own account.' });
      return;
    }
    user.is_active = Boolean(req.body.is_active);
  }
  user.updated_at = new Date().toISOString();
  res.json({
    id: user.id,
    phone: user.phone,
    first_name: user.first_name,
    last_name: user.last_name,
    email: user.email,
    is_seller: user.is_seller,
    is_staff: user.is_staff,
    is_active: user.is_active,
    national_code: user.national_code,
    created_at: user.created_at,
  });
});

adminRouter.delete('/users/:id', (req, res) => {
  const id = Number(req.params.id);
  if (id === req.user!.id) {
    res.status(400).json({ error: 'Cannot delete your own active admin account.' });
    return;
  }
  if (!db.users.delete(id)) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  res.status(204).send();
});

// PRODUCTS
adminRouter.get('/products', (req, res) => {
  const baseUrl = getBaseUrl(req);
  const products = Array.from(db.products.values())
    .sort((a, b) => a.id - b.id)
    .map((p) => serializeProduct(p, baseUrl));
  res.json(products);
});

adminRouter.post('/products', (req, res) => {
  const name = String(req.body?.name ?? '').trim();
  const categoryRaw = String(req.body?.category ?? 'electronics');
  const price = Number(req.body?.price);
  const offerRaw =
    req.body?.offer !== undefined && req.body?.offer !== null && req.body?.offer !== ''
      ? Number(req.body.offer)
      : null;
  const inventory = Number(req.body?.inventory ?? 0);
  const description = req.body?.description ? String(req.body.description) : null;
  const ownerId = req.body?.owner ? Number(req.body.owner) : req.user!.id;

  if (!name) {
    res.status(400).json({ error: 'Product name is required.' });
    return;
  }
  if (!isValidCategory(categoryRaw)) {
    res.status(400).json({ error: 'Invalid category.' });
    return;
  }
  if (!db.users.has(ownerId)) {
    res.status(400).json({ error: 'Owner user not found.' });
    return;
  }

  let offer: number | null = null;
  let offer_price: number | null = null;
  try {
    const computed = computeOfferPrice(price, offerRaw);
    offer = computed.offer;
    offer_price = computed.offer_price;
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid price or offer.' });
    return;
  }

  const now = new Date().toISOString();
  const product: Product = {
    id: nextId('products'),
    name,
    owner: ownerId,
    category: categoryRaw,
    price,
    offer,
    offer_price,
    inventory: Number.isFinite(inventory) && inventory >= 0 ? Math.floor(inventory) : 0,
    description,
    sold_count: 0,
    offer_start: null,
    offer_end: null,
    created_at: now,
    updated_at: now,
  };
  db.products.set(product.id, product);
  res.status(201).json(serializeProduct(product, getBaseUrl(req)));
});

adminRouter.patch('/products/:id', (req, res) => {
  const product = db.products.get(Number(req.params.id));
  if (!product) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  if (req.body?.name !== undefined) product.name = String(req.body.name).trim();
  if (req.body?.category !== undefined) {
    if (!isValidCategory(String(req.body.category))) {
      res.status(400).json({ error: 'Invalid category.' });
      return;
    }
    product.category = req.body.category;
  }
  if (req.body?.description !== undefined) {
    product.description = req.body.description === null ? null : String(req.body.description);
  }
  if (req.body?.inventory !== undefined) {
    const inv = Number(req.body.inventory);
    if (!Number.isFinite(inv) || inv < 0) {
      res.status(400).json({ error: 'Inventory must be a non-negative number.' });
      return;
    }
    product.inventory = Math.floor(inv);
  }
  const nextPrice = req.body?.price !== undefined ? Number(req.body.price) : product.price;
  const nextOffer =
    req.body?.offer !== undefined
      ? req.body.offer === null || req.body.offer === ''
        ? null
        : Number(req.body.offer)
      : product.offer;
  try {
    const computed = computeOfferPrice(nextPrice, nextOffer);
    product.price = nextPrice;
    product.offer = computed.offer;
    product.offer_price = computed.offer_price;
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid price or offer.' });
    return;
  }
  product.updated_at = new Date().toISOString();
  res.json(serializeProduct(product, getBaseUrl(req)));
});

adminRouter.delete('/products/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!db.products.delete(id)) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  for (const [k, v] of db.productInfo.entries()) {
    if (v.product === id) db.productInfo.delete(k);
  }
  for (const [k, v] of db.productImages.entries()) {
    if (v.product === id) db.productImages.delete(k);
  }
  for (const [k, v] of db.productRatings.entries()) {
    if (v.product === id) db.productRatings.delete(k);
  }
  for (const [k, v] of db.comments.entries()) {
    if (v.product === id) db.comments.delete(k);
  }
  res.status(204).send();
});

// ORDERS
adminRouter.get('/orders', (_req, res) => {
  const orders = Array.from(db.orders.values())
    .sort((a, b) => b.created.localeCompare(a.created))
    .map(serializeOrder);
  res.json(orders);
});

adminRouter.patch('/orders/:id', (req, res) => {
  const order = db.orders.get(Number(req.params.id));
  if (!order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  if (req.body?.status !== undefined) {
    const statusVal = String(req.body.status) as OrderStatus;
    if (!VALID_STATUSES.includes(statusVal)) {
      res.status(400).json({ error: 'Invalid order status.' });
      return;
    }
    order.status = statusVal;
  }
  order.updated = new Date().toISOString();
  res.json(serializeOrder(order));
});

adminRouter.delete('/orders/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!db.orders.delete(id)) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  for (const [k, v] of db.orderItems.entries()) {
    if (v.order === id) db.orderItems.delete(k);
  }
  res.status(204).send();
});

// COMMENTS & RATINGS
adminRouter.get('/comments', (_req, res) => {
  const comments = Array.from(db.comments.values())
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((c) => ({
      ...c,
      product_name: db.products.get(c.product)?.name ?? `#${c.product}`,
      user_phone: db.users.get(c.user)?.phone ?? `#${c.user}`,
    }));
  res.json(comments);
});

adminRouter.delete('/comments/:id', (req, res) => {
  if (!db.comments.delete(Number(req.params.id))) {
    res.status(404).json({ error: 'Comment not found.' });
    return;
  }
  res.status(204).send();
});

adminRouter.get('/ratings', (_req, res) => {
  const ratings = Array.from(db.productRatings.values())
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((r) => ({
      ...r,
      product_name: db.products.get(r.product)?.name ?? `#${r.product}`,
      user_phone: db.users.get(r.user)?.phone ?? `#${r.user}`,
    }));
  res.json(ratings);
});

adminRouter.delete('/ratings/:id', (req, res) => {
  if (!db.productRatings.delete(Number(req.params.id))) {
    res.status(404).json({ error: 'Rating not found.' });
    return;
  }
  res.status(204).send();
});

// ADDRESSES
adminRouter.get('/addresses', (_req, res) => {
  const addresses = Array.from(db.addresses.values())
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((a) => ({
      ...serializeAddress(a),
      user_phone: db.users.get(a.custom_user)?.phone ?? `#${a.custom_user}`,
    }));
  res.json(addresses);
});

adminRouter.delete('/addresses/:id', (req, res) => {
  if (!db.addresses.delete(Number(req.params.id))) {
    res.status(404).json({ error: 'Address not found.' });
    return;
  }
  res.status(204).send();
});
