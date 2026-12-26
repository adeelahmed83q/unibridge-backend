import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../utils/app-error';
import { verifyAuthToken } from '../utils/jwt';

export const AUTH_COOKIE_NAME = 'unibridge_token';

function extractToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }

  const cookieToken = req.cookies?.[AUTH_COOKIE_NAME];
  if (typeof cookieToken === 'string' && cookieToken.trim()) {
    return cookieToken.trim();
  }

  return null;
}

export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const token = extractToken(req);

  if (!token) {
    next(AppError.unauthorized('Authentication token is missing'));
    return;
  }

  try {
    req.user = verifyAuthToken(token);
    next();
  } catch {
    next(AppError.unauthorized('Invalid or expired authentication token'));
  }
}

export function requireRole(...allowedRoles: Array<'AGENT' | 'UNIVERSITY'>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(AppError.unauthorized());
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(AppError.forbidden(`This action requires role: ${allowedRoles.join(' or ')}`));
      return;
    }

    next();
  };
}
