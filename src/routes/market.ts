import { Router } from 'express';
import { requireAuth } from '../auth.js';
import {
  PRODUCT_CATEGORIES,
  computeOfferPrice,
  db,
  getAverageRating,
  getOrderingPrice,
  nextId,
  serializeProduct,
} from '../store.js';
import type { Comment, Product, ProductCategoryKey, ProductInfo, ProductRating } from '../types.js';

export const marketRouter = Router();

const PAGE_SIZE = 8;

function getBaseUrl(req: { protocol: string; get(name: string): string | undefined }): string {
  return `${req.protocol}://${req.get('host') ?? 'localhost:3000'}`;
}

function isValidCategory(value: string): value is ProductCategoryKey {
  return PRODUCT_CATEGORIES.some((c) => c.key === value);
}

// GET /api/market/categories/
marketRouter.get('/categories', (_req, res) => {
  res.json(PRODUCT_CATEGORIES);
});

// GET /api/market/products/ — supports DjangoFilter, SearchFilter, OrderingFilter, PageNumberPagination (8)
marketRouter.get('/products', (req, res) => {
  let products = Array.from(db.products.values());

  // ProductFilter filters
  const q = req.query;
  if (typeof q.category === 'string' && q.category.trim()) {
    products = products.filter((p) => p.category === q.category);
  }
  if (typeof q.name__iexact === 'string') {
    const val = q.name__iexact.toLowerCase();
    products = products.filter((p) => p.name.toLowerCase() === val);
  }
  if (typeof q.name__icontains === 'string') {
    const val = q.name__icontains.toLowerCase();
    products = products.filter((p) => p.name.toLowerCase().includes(val));
  }
  if (typeof q.description__iexact === 'string') {
    const val = q.description__iexact.toLowerCase();
    products = products.filter((p) => (p.description ?? '').toLowerCase() === val);
  }
  if (typeof q.description__icontains === 'string') {
    const val = q.description__icontains.toLowerCase();
    products = products.filter((p) => (p.description ?? '').toLowerCase().includes(val));
  }
  if (typeof q.price === 'string' && !Number.isNaN(Number(q.price))) {
    products = products.filter((p) => p.price === Number(q.price));
  }
  if (typeof q.price__lt === 'string' && !Number.isNaN(Number(q.price__lt))) {
    products = products.filter((p) => p.price < Number(q.price__lt));
  }
  if (typeof q.price__gt === 'string' && !Number.isNaN(Number(q.price__gt))) {
    products = products.filter((p) => p.price > Number(q.price__gt));
  }
  if (typeof q.price__range === 'string') {
    const [minStr, maxStr] = q.price__range.split(',');
    const min = Number(minStr);
    const max = Number(maxStr);
    if (!Number.isNaN(min) && !Number.isNaN(max)) {
      products = products.filter((p) => p.price >= min && p.price <= max);
    }
  }

  // SearchFilter (name, description)
  if (typeof q.search === 'string' && q.search.trim()) {
    const term = q.search.trim().toLowerCase();
    products = products.filter(
      (p) => p.name.toLowerCase().includes(term) || (p.description ?? '').toLowerCase().includes(term),
    );
  }

  // OrderingFilter (ordering_price, sold_count, average_rating)
  if (typeof q.ordering === 'string' && q.ordering.trim()) {
    const desc = q.ordering.startsWith('-');
    const field = desc ? q.ordering.slice(1) : q.ordering;
    const mult = desc ? -1 : 1;

    if (field === 'ordering_price') {
      products.sort((a, b) => (getOrderingPrice(a) - getOrderingPrice(b)) * mult);
    } else if (field === 'sold_count') {
      products.sort((a, b) => (a.sold_count - b.sold_count) * mult);
    } else if (field === 'average_rating') {
      products.sort((a, b) => ((getAverageRating(a.id) ?? 0) - (getAverageRating(b.id) ?? 0)) * mult);
    }
  } else {
    products.sort((a, b) => a.created_at.localeCompare(b.created_at));
  }

  // PageNumberPagination
  const page = Math.max(1, Number(q.page ?? 1) || 1);
  const count = products.length;
  const start = (page - 1) * PAGE_SIZE;
  const paged = products.slice(start, start + PAGE_SIZE);
  const baseUrl = getBaseUrl(req);
  const makePageUrl = (p: number) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(q)) {
      if (k !== 'page' && typeof v === 'string') params.set(k, v);
    }
    params.set('page', String(p));
    return `${baseUrl}/api/market/products/?${params.toString()}`;
  };

  res.json({
    count,
    next: start + PAGE_SIZE < count ? makePageUrl(page + 1) : null,
    previous: page > 1 ? makePageUrl(page - 1) : null,
    results: paged.map((p) => serializeProduct(p, baseUrl)),
  });
});

// GET /api/market/products/:id/
marketRouter.get('/products/:id', (req, res) => {
  const product = db.products.get(Number(req.params.id));
  if (!product) {
    res.status(404).json({ detail: 'Not found.' });
    return;
  }
  res.json(serializeProduct(product, getBaseUrl(req)));
});

// POST /api/market/products/ (seller only)
marketRouter.post('/products', requireAuth, (req, res) => {
  if (!req.user!.is_seller) {
    res.status(400).json({ error: 'You are not seller!' });
    return;
  }

  const name = String(req.body?.name ?? '').trim();
  const categoryRaw = String(req.body?.category ?? 'electronics');
  const price = Number(req.body?.price);
  const offerRaw = req.body?.offer !== undefined && req.body?.offer !== null && req.body?.offer !== '' ? Number(req.body.offer) : null;
  const inventory = Number(req.body?.inventory ?? 0);
  const description = req.body?.description ? String(req.body.description) : null;
  const infoList = Array.isArray(req.body?.info) ? req.body.info : [];

  if (!name) {
    res.status(400).json({ name: ['This field is required.'] });
    return;
  }
  if (!isValidCategory(categoryRaw)) {
    res.status(400).json({ category: ['Invalid category choice.'] });
    return;
  }
  const duplicate = Array.from(db.products.values()).some(
    (p) => p.name === name && p.owner === req.user!.id,
  );
  if (duplicate) {
    res.status(400).json({ error: 'You already have a product with this name.' });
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
    owner: req.user!.id,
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

  for (const item of infoList) {
    const pi: ProductInfo = {
      id: nextId('productInfo'),
      product: product.id,
      title: item?.title ?? null,
      text: item?.text ?? null,
      created_at: now,
      updated_at: now,
    };
    db.productInfo.set(pi.id, pi);
  }

  res.status(201).json(serializeProduct(product, getBaseUrl(req)));
});

// PUT/PATCH /api/market/products/:id/ (owner & seller only)
function handleProductUpdate(
  req: Parameters<Parameters<typeof marketRouter.put>[1]>[0],
  res: Parameters<Parameters<typeof marketRouter.put>[1]>[1],
) {
  const product = db.products.get(Number(req.params.id));
  if (!product) {
    res.status(404).json({ detail: 'Not found.' });
    return;
  }
  if (product.owner !== req.user!.id) {
    res.status(403).json({ error: 'You are not owner of this product!' });
    return;
  }
  if (!req.user!.is_seller) {
    res.status(400).json({ error: 'You are not seller!' });
    return;
  }

  if (req.body?.name !== undefined) product.name = String(req.body.name).trim();
  if (req.body?.category !== undefined) {
    if (!isValidCategory(String(req.body.category))) {
      res.status(400).json({ category: ['Invalid category choice.'] });
      return;
    }
    product.category = req.body.category;
  }
  if (req.body?.description !== undefined) {
    product.description = req.body.description === null ? null : String(req.body.description);
  }
  if (req.body?.inventory !== undefined) {
    product.inventory = Math.max(0, Math.floor(Number(req.body.inventory)));
  }

  const nextPrice = req.body?.price !== undefined ? Number(req.body.price) : product.price;
  const nextOffer = req.body?.offer !== undefined ? (req.body.offer === null || req.body.offer === '' ? null : Number(req.body.offer)) : product.offer;
  try {
    const computed = computeOfferPrice(nextPrice, nextOffer);
    product.price = nextPrice;
    product.offer = computed.offer;
    product.offer_price = computed.offer_price;
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid price or offer.' });
    return;
  }

  const now = new Date().toISOString();
  if (Array.isArray(req.body?.info)) {
    for (const [id, info] of db.productInfo.entries()) {
      if (info.product === product.id) db.productInfo.delete(id);
    }
    for (const item of req.body.info) {
      const pi: ProductInfo = {
        id: nextId('productInfo'),
        product: product.id,
        title: item?.title ?? null,
        text: item?.text ?? null,
        created_at: now,
        updated_at: now,
      };
      db.productInfo.set(pi.id, pi);
    }
  }

  product.updated_at = now;
  res.json(serializeProduct(product, getBaseUrl(req)));
}

marketRouter.put('/products/:id', requireAuth, handleProductUpdate);
marketRouter.patch('/products/:id', requireAuth, handleProductUpdate);

// DELETE /api/market/products/:id/ (owner & seller only)
marketRouter.delete('/products/:id', requireAuth, (req, res) => {
  const product = db.products.get(Number(req.params.id));
  if (!product) {
    res.status(404).json({ detail: 'Not found.' });
    return;
  }
  if (product.owner !== req.user!.id) {
    res.status(403).json({ error: 'You are not owner of this product!' });
    return;
  }
  if (!req.user!.is_seller) {
    res.status(400).json({ error: 'You are not seller!' });
    return;
  }
  db.products.delete(product.id);
  res.status(204).send();
});

// GET /api/market/related_products/:product_id
marketRouter.get('/related_products/:product_id', (req, res) => {
  const product = db.products.get(Number(req.params.product_id));
  if (!product) {
    res.json([]);
    return;
  }
  const baseUrl = getBaseUrl(req);
  const related = Array.from(db.products.values())
    .filter((p) => p.category === product.category && p.id !== product.id)
    .slice(0, 10)
    .map((p) => {
      const images = Array.from(db.productImages.values())
        .filter((img) => img.product === p.id)
        .map((img) => ({
          product: img.product,
          image_url: img.image_file ? `${baseUrl}${img.image_file}` : null,
          title: img.title,
          description: img.description,
        }));
      return {
        id: p.id,
        name: p.name,
        category: p.category,
        price: p.price,
        offer: p.offer,
        offer_price: p.offer_price,
        images,
      };
    });

  res.json(related);
});

// POST /api/market/rate_product/
marketRouter.post('/rate_product', requireAuth, (req, res) => {
  const productId = Number(req.body?.product);
  const stars = Number(req.body?.stars);

  if (!db.products.has(productId)) {
    res.status(400).json({ product: ['Invalid product id.'] });
    return;
  }
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) {
    res.status(400).json({ stars: ['Stars must be an integer between 1 and 5.'] });
    return;
  }

  const existing = Array.from(db.productRatings.values()).find(
    (r) => r.product === productId && r.user === req.user!.id,
  );
  if (existing) {
    res.status(400).json({ detail: 'You have already rated this product.' });
    return;
  }

  const rating: ProductRating = {
    id: nextId('productRatings'),
    product: productId,
    user: req.user!.id,
    stars,
    created_at: new Date().toISOString(),
  };
  db.productRatings.set(rating.id, rating);

  res.status(201).json({ product: rating.product, stars: rating.stars });
});

// CommentViewSet at /api/market/comments/
marketRouter.get('/comments', (req, res) => {
  let comments = Array.from(db.comments.values()).sort((a, b) =>
    b.created_at.localeCompare(a.created_at),
  );
  if (req.query.product) {
    const productId = Number(req.query.product);
    comments = comments.filter((c) => c.product === productId);
  }
  res.json(
    comments.map((c) => ({
      id: c.id,
      user: c.user,
      product: c.product,
      title: c.title,
      text: c.text,
    })),
  );
});

marketRouter.get('/comments/:id', (req, res) => {
  const comment = db.comments.get(Number(req.params.id));
  if (!comment) {
    res.status(404).json({ detail: 'Not found.' });
    return;
  }
  res.json({
    id: comment.id,
    user: comment.user,
    product: comment.product,
    title: comment.title,
    text: comment.text,
  });
});

marketRouter.post('/comments', requireAuth, (req, res) => {
  const productId = Number(req.body?.product);
  const title = String(req.body?.title ?? '').trim();
  const text = String(req.body?.text ?? '').trim();

  if (!db.products.has(productId)) {
    res.status(400).json({ product: ['Valid product id is required.'] });
    return;
  }
  if (!title || !text) {
    res.status(400).json({ error: 'title and text are required.' });
    return;
  }

  const now = new Date().toISOString();
  const comment: Comment = {
    id: nextId('comments'),
    user: req.user!.id,
    product: productId,
    title,
    text,
    created_at: now,
    updated_at: now,
  };
  db.comments.set(comment.id, comment);

  res.status(201).json({
    id: comment.id,
    user: comment.user,
    product: comment.product,
    title: comment.title,
    text: comment.text,
  });
});

marketRouter.delete('/comments/:id', requireAuth, (req, res) => {
  const comment = db.comments.get(Number(req.params.id));
  if (!comment) {
    res.status(404).json({ detail: 'Not found.' });
    return;
  }
  if (comment.user !== req.user!.id) {
    res.status(403).json({ detail: 'You do not have permission to delete this comment.' });
    return;
  }
  db.comments.delete(comment.id);
  res.status(204).send();
});
