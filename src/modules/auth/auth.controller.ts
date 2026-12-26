import type { Request, Response } from 'express';
import { env } from '../../config/env';
import { AUTH_COOKIE_NAME } from '../../middleware/auth.middleware';
import { asyncHandler } from '../../utils/async-handler';
import { AppError } from '../../utils/app-error';
import { getUserById, loginUser, registerAgent } from './auth.service';

const COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function setAuthCookie(res: Response, token: string): void {
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: env.NODE_ENV === 'production' ? 'none' : 'lax',
    maxAge: COOKIE_MAX_AGE_MS,
    path: '/',
  });
}

export const register = asyncHandler(async (req: Request, res: Response) => {
  const result = await registerAgent(req.body);
  setAuthCookie(res, result.token);

  res.status(201).json({
    success: true,
    data: result,
  });
});

export const login = asyncHandler(async (req: Request, res: Response) => {
  const result = await loginUser(req.body);
  setAuthCookie(res, result.token);

  res.status(200).json({
    success: true,
    data: result,
  });
});

export const logout = asyncHandler(async (_req: Request, res: Response) => {
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: env.NODE_ENV === 'production' ? 'none' : 'lax',
    path: '/',
  });

  res.status(200).json({
    success: true,
    message: 'Signed out successfully.',
  });
});

export const me = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) {
    throw AppError.unauthorized();
  }
  const user = await getUserById(req.user.sub);
  res.status(200).json({
    success: true,
    data: { user },
  });
});
