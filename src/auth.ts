import type { NextFunction, Request, Response } from 'express';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { db } from './store.js';

// Uses env SECRET_KEY when provided; falls back to an ephemeral runtime secret for dev boot
const JWT_SECRET =
  process.env.SECRET_KEY && process.env.SECRET_KEY.trim().length > 0
    ? process.env.SECRET_KEY
    : crypto.randomBytes(32).toString('hex');

export function getJwtSecret(): string {
  return JWT_SECRET;
}

interface TokenPayload {
  user_id: number;
  token_type: 'access' | 'refresh';
}

export function createTokenPair(userId: number): { access: string; refresh: string } {
  // Matches SIMPLE_JWT lifetimes: access 1 week, refresh 30 days
  const access = jwt.sign({ user_id: userId, token_type: 'access' } satisfies TokenPayload, JWT_SECRET, {
    expiresIn: '7d',
  });
  const refresh = jwt.sign({ user_id: userId, token_type: 'refresh' } satisfies TokenPayload, JWT_SECRET, {
    expiresIn: '30d',
  });
  return { access, refresh };
}

export function verifyRefreshToken(token: string): number | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as TokenPayload;
    if (decoded.token_type !== 'refresh' || typeof decoded.user_id !== 'number') {
      return null;
    }
    return decoded.user_id;
  } catch {
    return null;
  }
}

// Populates req.user from Bearer JWT or session cookie when present
export function attachUser(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    try {
      const decoded = jwt.verify(token, JWT_SECRET) as TokenPayload;
      if (decoded.token_type === 'access' && typeof decoded.user_id === 'number') {
        const user = db.users.get(decoded.user_id);
        if (user && user.is_active) {
          req.user = user;
        }
      }
    } catch {
      // Invalid token leaves req.user undefined
    }
  } else if (req.session?.userId) {
    const user = db.users.get(req.session.userId);
    if (user && user.is_active) {
      req.user = user;
    }
  }
  next();
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ detail: 'Authentication credentials were not provided.' });
    return;
  }
  next();
}
