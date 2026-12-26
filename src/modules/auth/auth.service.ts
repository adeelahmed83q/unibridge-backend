import bcrypt from 'bcryptjs';
import { prisma } from '../../config/prisma';
import { AppError } from '../../utils/app-error';
import { signAuthToken } from '../../utils/jwt';
import type { LoginInput, RegisterInput } from './auth.schema';

const SALT_ROUNDS = 10;

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: 'AGENT' | 'UNIVERSITY';
  createdAt: Date;
}

const publicUserSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  createdAt: true,
} as const;

export async function registerAgent(input: RegisterInput): Promise<{ user: PublicUser; token: string }> {
  const existing = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true },
  });

  if (existing) {
    throw AppError.conflict('An account with this email already exists.');
  }

  const passwordHash = await bcrypt.hash(input.password, SALT_ROUNDS);

  // Security: Public signup always creates AGENT accounts only.
  // University accounts are provisioned administratively (or seeded for evaluation).
  const user = await prisma.user.create({
    data: {
      name: input.name,
      email: input.email,
      passwordHash,
      role: 'AGENT',
    },
    select: publicUserSelect,
  });

  const token = signAuthToken({
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  });

  return { user, token };
}

export async function loginUser(input: LoginInput): Promise<{ user: PublicUser; token: string }> {
  const account = await prisma.user.findUnique({
    where: { email: input.email },
    select: {
      ...publicUserSelect,
      passwordHash: true,
    },
  });

  if (!account) {
    throw AppError.unauthorized('Invalid email or password.');
  }

  const validPassword = await bcrypt.compare(input.password, account.passwordHash);
  if (!validPassword) {
    throw AppError.unauthorized('Invalid email or password.');
  }

  const { passwordHash: _passwordHash, ...user } = account;

  const token = signAuthToken({
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  });

  return { user, token };
}

export async function getUserById(userId: string): Promise<PublicUser> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: publicUserSelect,
  });

  if (!user) {
    throw AppError.notFound('User account not found.');
  }

  return user;
}
