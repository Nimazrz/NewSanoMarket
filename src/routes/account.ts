import { Router } from 'express';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { createTokenPair, requireAuth, verifyRefreshToken } from '../auth.js';
import { db, nextId, redisStore, serializeAddress } from '../store.js';
import type { Address, CustomUser } from '../types.js';

export const accountRouter = Router();
export const tokenRouter = Router();

function findUserByPhone(phone: string): CustomUser | undefined {
  return Array.from(db.users.values()).find((u) => u.phone === phone);
}

// POST /api/token/ — matches SimpleJWT TokenObtainPairView (USERNAME_FIELD = 'phone')
tokenRouter.post('/', (req, res) => {
  const phone = String(req.body?.phone ?? '').trim();
  const password = String(req.body?.password ?? '');
  if (!phone || !password) {
    res.status(400).json({ detail: 'phone and password are required.' });
    return;
  }

  const user = findUserByPhone(phone);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    res.status(401).json({ detail: 'No active account found with the given credentials' });
    return;
  }

  user.last_login = new Date().toISOString();
  req.session.userId = user.id;
  const tokens = createTokenPair(user.id);
  res.json(tokens);
});

// POST /api/token/refresh/ — matches SimpleJWT TokenRefreshView
tokenRouter.post('/refresh', (req, res) => {
  const refresh = String(req.body?.refresh ?? '');
  if (!refresh) {
    res.status(400).json({ refresh: ['This field is required.'] });
    return;
  }
  const userId = verifyRefreshToken(refresh);
  if (!userId || !db.users.has(userId)) {
    res.status(401).json({ detail: 'Token is invalid or expired', code: 'token_not_valid' });
    return;
  }
  const { access } = createTokenPair(userId);
  res.json({ access });
});

// GET /api/account/auth/user/
accountRouter.get('/auth/user', requireAuth, (req, res) => {
  res.json({ id: req.user!.id, phone: req.user!.phone });
});

// POST /api/account/signup/
accountRouter.post('/signup', (req, res) => {
  const phone = String(req.body?.phone ?? '').trim();
  const first_name = String(req.body?.first_name ?? '').trim();
  const last_name = String(req.body?.last_name ?? '').trim();
  const emailRaw = req.body?.email;
  const email = emailRaw ? String(emailRaw).trim() : null;
  const password = String(req.body?.password ?? '');
  const password2 = String(req.body?.password2 ?? '');
  const is_seller = Boolean(req.body?.is_seller ?? false);
  const national_code = req.body?.national_code ? String(req.body.national_code).trim() : null;

  const errors: Record<string, string[]> = {};
  if (!phone) errors.phone = ['This field is required.'];
  else if (!/^\d{1,11}$/.test(phone)) errors.phone = ['Phone must be numeric and up to 11 digits.'];
  else if (findUserByPhone(phone)) errors.phone = ['User with this phone already exists.'];

  if (!first_name) errors.first_name = ['This field is required.'];
  if (!last_name) errors.last_name = ['This field is required.'];
  if (!password) errors.password = ['This field is required.'];
  if (password !== password2) errors.password = ['passwords must match'];
  if (email && Array.from(db.users.values()).some((u) => u.email === email)) {
    errors.email = ['User with this email already exists.'];
  }
  if (is_seller && !national_code) {
    errors.national_code = ['National code is required for sellers'];
  }

  if (Object.keys(errors).length > 0) {
    res.status(400).json(errors);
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
    is_staff: false,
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
  });
});

// POST /api/account/signin/ (mocked SMS + in-memory Redis OTP)
accountRouter.post('/signin', (req, res) => {
  const phone = String(req.body?.phone ?? '').trim();
  if (!phone || !/^\d+$/.test(phone)) {
    res.status(400).json({ phone: ['phone field is not valid'] });
    return;
  }

  if (redisStore.exists(`verify_${phone}`)) {
    res.status(200).json({ message: 'Your code has been sent already' });
    return;
  }

  const user = findUserByPhone(phone);
  if (!user) {
    res.status(400).json({ message: 'You have not signed up' });
    return;
  }

  const code = String(crypto.randomInt(1000, 10000));
  const tempId = crypto.randomUUID();
  redisStore.hset(`verify_${tempId}`, { phone, code });
  redisStore.expire(`verify_${tempId}`, 120);
  console.log(`[SanoMarket SMS Mock] Sending code ${code} to phone ${phone}`);

  res.status(200).json({
    message: 'The code has been sent',
    verify_token: tempId,
    dev_code: code,
  });
});

// POST /api/account/verify_code/
accountRouter.post('/verify_code', (req, res) => {
  const code = String(req.body?.code ?? '').trim();
  const verify_token = String(req.body?.verify_token ?? '').trim();

  if (!verify_token) {
    res.status(400).json({ message: 'token has not been sent! try again.' });
    return;
  }
  if (!code) {
    res.status(400).json({ code: ['This field is required.'] });
    return;
  }

  const key = `verify_${verify_token}`;
  if (!redisStore.exists(key)) {
    res.status(400).json({ message: 'Code does not exist or expired' });
    return;
  }

  const storedCode = redisStore.hget(key, 'code');
  const storedPhone = redisStore.hget(key, 'phone');

  if (storedCode !== code || !storedPhone) {
    res.status(400).json({ message: 'Wrong code' });
    return;
  }

  const user = findUserByPhone(storedPhone);
  if (!user) {
    res.status(404).json({ message: 'User not found' });
    return;
  }

  user.last_login = new Date().toISOString();
  redisStore.del(key);
  const { access, refresh } = createTokenPair(user.id);
  req.session.userId = user.id;

  res.status(200).json({
    message: 'Code verified',
    access,
    refresh,
  });
});

// POST /api/account/logout/
accountRouter.post('/logout', (req, res) => {
  if (!req.user) {
    res.status(400).json({ detail: 'Not authenticated' });
    return;
  }
  req.session.userId = undefined;
  res.status(200).json({ message: 'you have logged out succesfully' });
});

// GET /api/account/profile/
accountRouter.get('/profile', requireAuth, (req, res) => {
  const user = req.user!;
  const addresses = Array.from(db.addresses.values())
    .filter((a) => a.custom_user === user.id)
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map(serializeAddress);

  res.json({
    id: user.id,
    phone: user.phone,
    first_name: user.first_name,
    last_name: user.last_name,
    email: user.email,
    national_code: user.national_code,
    is_seller: Boolean(user.is_seller),
    is_staff: Boolean(user.is_staff),
    addresses,
  });
});

// AddressViewset CRUD at /api/account/address/
accountRouter.get('/address', requireAuth, (req, res) => {
  const addresses = Array.from(db.addresses.values())
    .filter((a) => a.custom_user === req.user!.id)
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map(serializeAddress);
  res.json(addresses);
});

accountRouter.post('/address', requireAuth, (req, res) => {
  const province = String(req.body?.province ?? '').trim();
  const city = String(req.body?.city ?? '').trim();
  const postal_code = String(req.body?.postal_code ?? '').trim();
  const addressText = String(req.body?.address ?? '').trim();

  if (!province || !city || !postal_code || !addressText) {
    res.status(400).json({ error: 'province, city, postal_code, and address are required.' });
    return;
  }

  const now = new Date().toISOString();
  const address: Address = {
    id: nextId('addresses'),
    custom_user: req.user!.id,
    province,
    city,
    postal_code,
    address: addressText,
    created_at: now,
    updated_at: now,
  };
  db.addresses.set(address.id, address);
  res.status(201).json(serializeAddress(address));
});

accountRouter.get('/address/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const address = db.addresses.get(id);
  if (!address || address.custom_user !== req.user!.id) {
    res.status(404).json({ detail: 'Not found.' });
    return;
  }
  res.json(serializeAddress(address));
});

function updateAddress(req: Parameters<Parameters<typeof accountRouter.put>[1]>[0], res: Parameters<Parameters<typeof accountRouter.put>[1]>[1]) {
  const id = Number(req.params.id);
  const address = db.addresses.get(id);
  if (!address || address.custom_user !== req.user!.id) {
    res.status(404).json({ detail: 'Not found.' });
    return;
  }
  if (req.body?.province !== undefined) address.province = String(req.body.province).trim();
  if (req.body?.city !== undefined) address.city = String(req.body.city).trim();
  if (req.body?.postal_code !== undefined) address.postal_code = String(req.body.postal_code).trim();
  if (req.body?.address !== undefined) address.address = String(req.body.address).trim();
  address.updated_at = new Date().toISOString();
  res.json(serializeAddress(address));
}

accountRouter.put('/address/:id', requireAuth, updateAddress);
accountRouter.patch('/address/:id', requireAuth, updateAddress);

accountRouter.delete('/address/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const address = db.addresses.get(id);
  if (!address || address.custom_user !== req.user!.id) {
    res.status(404).json({ detail: 'Not found.' });
    return;
  }
  db.addresses.delete(id);
  res.status(204).send();
});
