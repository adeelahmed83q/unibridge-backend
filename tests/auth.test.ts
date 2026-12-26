import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';

const mockPrisma = vi.hoisted(() => ({
  user: {
    findUnique: vi.fn(),
    create: vi.fn(),
  },
  $queryRaw: vi.fn(),
}));

vi.mock('../src/config/prisma', () => ({
  prisma: mockPrisma,
}));

import { createApp } from '../src/app';

const app = createApp();

describe('Health & Auth API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('GET /api/health returns 200 when database responds', async () => {
    mockPrisma.$queryRaw.mockResolvedValueOnce([{ '?column?': 1 }]);
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.database).toBe('connected');
  });

  it('POST /api/auth/register creates an AGENT account and ignores role escalation attempts', async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce(null);
    mockPrisma.user.create.mockImplementationOnce(async ({ data }) => ({
      id: '11111111-1111-4111-8111-111111111111',
      name: data.name,
      email: data.email,
      role: data.role,
      createdAt: new Date(),
    }));

    const res = await request(app).post('/api/auth/register').send({
      name: 'New Agent',
      email: 'new.agent@example.com',
      password: 'Password123',
      role: 'UNIVERSITY', // Must be ignored by backend!
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.role).toBe('AGENT');
    expect(res.body.data.token).toBeTypeOf('string');
    expect(mockPrisma.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ role: 'AGENT' }),
      })
    );
  });

  it('POST /api/auth/register rejects weak password', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Agent',
      email: 'weak@example.com',
      password: 'weak',
    });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('BAD_REQUEST');
  });

  it('POST /api/auth/login returns 401 for wrong password', async () => {
    const passwordHash = await bcrypt.hash('Correct123', 4);
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: '11111111-1111-4111-8111-111111111111',
      name: 'Agent One',
      email: 'agent1@example.com',
      role: 'AGENT',
      passwordHash,
      createdAt: new Date(),
    });

    const res = await request(app).post('/api/auth/login').send({
      email: 'agent1@example.com',
      password: 'WrongPassword1',
    });

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it('GET /api/auth/me rejects unauthenticated requests', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
  });
});
