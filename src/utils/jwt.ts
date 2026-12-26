import jwt, { type SignOptions } from 'jsonwebtoken';
import { env } from '../config/env';

export interface AuthTokenPayload {
  sub: string;
  email: string;
  name: string;
  role: 'AGENT' | 'UNIVERSITY';
}

export function signAuthToken(payload: AuthTokenPayload): string {
  const options: SignOptions = {
    expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn'],
  };
  return jwt.sign(payload, env.JWT_SECRET, options);
}

export function verifyAuthToken(token: string): AuthTokenPayload {
  const decoded = jwt.verify(token, env.JWT_SECRET) as jwt.JwtPayload;

  if (
    typeof decoded.sub !== 'string' ||
    typeof decoded.email !== 'string' ||
    typeof decoded.name !== 'string' ||
    (decoded.role !== 'AGENT' && decoded.role !== 'UNIVERSITY')
  ) {
    throw new Error('Malformed token payload');
  }

  return {
    sub: decoded.sub,
    email: decoded.email,
    name: decoded.name,
    role: decoded.role,
  };
}
