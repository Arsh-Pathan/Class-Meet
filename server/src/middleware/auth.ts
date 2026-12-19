import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { getUserById } from '../db/database.js';
import { PublicUser, toPublicUser, UserRole } from '../types.js';

export interface SessionTokenPayload {
  sub: string;
  role: UserRole;
}

declare global {
  namespace Express {
    interface Request {
      user?: PublicUser;
    }
  }
}

export const SESSION_DURATION_MS = 30 * 24 * 60 * 60 * 1000;

export function signSessionToken(user: PublicUser, rememberMe = true): string {
  const payload: SessionTokenPayload = { sub: user.id, role: user.role };
  return jwt.sign(payload, config.jwtSecret, { expiresIn: rememberMe ? '30d' : '1d' });
}

export function verifySessionToken(token: string | undefined): PublicUser | null {
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, config.jwtSecret) as SessionTokenPayload;
    if (!decoded?.sub) return null;
    const row = getUserById(decoded.sub);
    if (!row) return null;
    return toPublicUser(row);
  } catch {
    return null;
  }
}

export function extractTokenFromRequest(req: Request): string | undefined {
  const cookieToken = req.cookies?.[config.cookieName];
  if (typeof cookieToken === 'string' && cookieToken.length > 0) {
    return cookieToken;
  }
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return undefined;
}

export function isRequestSecure(req: Request): boolean {
  if (req.secure) return true;
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string' && proto.split(',')[0].trim() === 'https') {
    return true;
  }
  return false;
}

export function setSessionCookie(
  req: Request,
  res: Response,
  token: string,
  rememberMe = true
): void {
  res.cookie(config.cookieName, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isRequestSecure(req),
    path: '/',
    ...(rememberMe
      ? {
          maxAge: SESSION_DURATION_MS,
          expires: new Date(Date.now() + SESSION_DURATION_MS),
        }
      : {}),
  });
}

export function clearSessionCookie(req: Request, res: Response): void {
  res.clearCookie(config.cookieName, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isRequestSecure(req),
    path: '/',
  });
}

export function attachUser(req: Request, _res: Response, next: NextFunction): void {
  const token = extractTokenFromRequest(req);
  req.user = verifySessionToken(token) ?? undefined;
  next();
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  next();
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  if (req.user.role !== 'admin') {
    res.status(403).json({ error: 'Administrator access required' });
    return;
  }
  next();
}

export function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}
