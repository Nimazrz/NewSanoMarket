import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import compression from 'compression';
import session from 'express-session';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { attachUser, getJwtSecret } from './auth.js';
import { accountRouter, tokenRouter } from './routes/account.js';
import { marketRouter } from './routes/market.js';
import { cartRouter } from './routes/cart.js';
import { ordersRouter } from './routes/orders.js';
import { adminRouter } from './routes/admin.js';
import { db } from './store.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const app = express();
const PORT = Number(process.env.PORT ?? 3000);
const HOST = '0.0.0.0';

app.set('trust proxy', 1);
app.use(compression({ threshold: 1024 }));

app.use(
  cors({
    origin: true,
    credentials: true,
  }),
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(
  session({
    secret: getJwtSecret(),
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    },
  }),
);

app.use(attachUser);

// Basic same-origin guard for cookie-authenticated mutations on /api/admin
app.use('/api/admin', (req, res, next) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && !req.headers.authorization) {
    const origin = req.headers.origin;
    const expectedHost = (req.headers['x-forwarded-host'] ?? req.headers.host ?? '')
      .toString()
      .split(',')[0]
      .trim();
    if (origin && expectedHost) {
      try {
        const originHost = new URL(origin).host;
        if (originHost !== expectedHost) {
          res.status(403).json({ detail: 'Cross-origin mutation blocked.' });
          return;
        }
      } catch {
        res.status(403).json({ detail: 'Invalid origin.' });
        return;
      }
    }
  }
  next();
});

const STATIC_CACHE_SET_HEADERS = (res: express.Response, filePath: string) => {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.html' || ext === '.css' || ext === '.js' || ext === '.mjs') {
    res.setHeader('Cache-Control', 'no-cache');
  } else if (['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.woff', '.woff2', '.ttf', '.ico'].includes(ext)) {
    res.setHeader('Cache-Control', 'public, max-age=604800');
  }
};

// Static product images from existing /media directory
app.use('/media', express.static(path.join(ROOT_DIR, 'media'), { etag: true, maxAge: '7d' }));

// Static JS frontend storefront assets
app.use(express.static(path.join(ROOT_DIR, 'public'), { etag: true, setHeaders: STATIC_CACHE_SET_HEADERS }));

// API Routes (preserving exact Django URL layout)
app.use('/api/token', tokenRouter);
app.use('/api/account', accountRouter);
app.use('/api/market', marketRouter);
app.use('/api/cart', cartRouter);
app.use('/api/orders', ordersRouter);
app.use('/api/admin', adminRouter);

// Private Admin DB Control Panel UI (not linked anywhere in storefront)
const rawAdminPath = (process.env.ADMIN_PATH ?? '/sano-ctrl-panel').trim();
const ADMIN_PATH = ('/' + rawAdminPath.replace(/^\/+|\/+$/g, '')).replace(/\/+$/, '') || '/sano-ctrl-panel';
app.get([ADMIN_PATH, `${ADMIN_PATH}/`], (_req, res) => {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.sendFile(path.join(ROOT_DIR, 'private', 'admin.html'));
});

// API directory endpoint at GET /api
const API_ENDPOINTS = [
  { method: 'POST', path: '/api/token/', desc: 'Obtain JWT access/refresh pair (phone, password)' },
  { method: 'POST', path: '/api/token/refresh/', desc: 'Refresh JWT access token' },
  { method: 'POST', path: '/api/account/signup/', desc: 'Register user (buyer or seller)' },
  { method: 'POST', path: '/api/account/signin/', desc: 'Request mock SMS verification code' },
  { method: 'POST', path: '/api/account/verify_code/', desc: 'Verify code and issue JWT tokens' },
  { method: 'POST', path: '/api/account/logout/', desc: 'Log out current session' },
  { method: 'GET', path: '/api/account/auth/user/', desc: 'Get authenticated user summary' },
  { method: 'GET', path: '/api/account/profile/', desc: 'Get profile and saved addresses' },
  { method: 'GET/POST/PUT/DELETE', path: '/api/account/address/', desc: 'Manage user addresses' },
  { method: 'GET', path: '/api/market/categories/', desc: 'List 14 product categories' },
  { method: 'GET/POST/PUT/DELETE', path: '/api/market/products/', desc: 'Products CRUD with filter, search, ordering, pagination' },
  { method: 'GET', path: '/api/market/related_products/:product_id', desc: 'Related products in same category' },
  { method: 'POST', path: '/api/market/rate_product/', desc: 'Rate product (1–5 stars)' },
  { method: 'GET/POST/DELETE', path: '/api/market/comments/', desc: 'Product comments' },
  { method: 'GET', path: '/api/cart/cart/', desc: 'View session shopping cart' },
  { method: 'POST', path: '/api/cart/cart/add/', desc: 'Add item to cart' },
  { method: 'POST', path: '/api/cart/cart/decrease/', desc: 'Decrease item quantity' },
  { method: 'POST', path: '/api/cart/cart/remove-item/', desc: 'Remove item from cart' },
  { method: 'POST', path: '/api/cart/cart/clear/', desc: 'Clear cart' },
  { method: 'POST', path: '/api/cart/cart/create-order/', desc: 'Checkout cart into an order' },
  { method: 'GET/POST/PUT/DELETE', path: '/api/orders/orders/', desc: 'Manage buyer orders' },
  { method: 'POST', path: '/api/orders/payment/request/', desc: 'Start simulated ZarinPal sandbox payment' },
  { method: 'GET', path: '/api/orders/payment/verify/', desc: 'Verify simulated payment & update inventory' },
];

app.get('/api', (_req, res) => {
  res.json({
    name: 'SanoMarket API',
    runtime: 'Node.js / Express (TypeScript)',
    storage: 'In-memory store (resets on restart)',
    counts: {
      users: db.users.size,
      products: db.products.size,
      comments: db.comments.size,
      orders: db.orders.size,
    },
    endpoints: API_ENDPOINTS,
  });
});

app.use((_req, res) => {
  res.status(404).json({ detail: 'Not found.' });
});

app.listen(PORT, HOST, () => {
  console.log(`SanoMarket listening on http://${HOST}:${PORT}`);
});
