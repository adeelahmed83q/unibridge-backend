import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { signAuthToken } from '../src/utils/jwt';

const mockPrisma = vi.hoisted(() => ({
  application: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    count: vi.fn(),
    groupBy: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  statusHistory: {
    create: vi.fn(),
  },
  user: {
    findMany: vi.fn().mockResolvedValue([]),
  },
  $transaction: vi.fn(),
}));

vi.mock('../src/config/prisma', () => ({
  prisma: mockPrisma,
}));

vi.mock('../src/services/storage.service', () => ({
  uploadPhotoToStorage: vi.fn().mockResolvedValue({
    url: 'https://example.supabase.co/storage/v1/object/public/student-photos/agents/test.png',
    storagePath: 'agents/test.png',
  }),
  removePhotoFromStorage: vi.fn().mockResolvedValue(undefined),
}));

import { uploadPhotoToStorage } from '../src/services/storage.service';
import { createApp } from '../src/app';

const app = createApp();

const AGENT_1 = {
  sub: '11111111-1111-4111-8111-111111111111',
  email: 'agent1@example.com',
  name: 'Agent One',
  role: 'AGENT' as const,
};

const AGENT_2 = {
  sub: '22222222-2222-4222-8222-222222222222',
  email: 'agent2@example.com',
  name: 'Agent Two',
  role: 'AGENT' as const,
};

const UNIVERSITY = {
  sub: '33333333-3333-4333-8333-333333333333',
  email: 'admissions@unibridge.edu',
  name: 'Admissions Office',
  role: 'UNIVERSITY' as const,
};

const APP_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

const agent1Token = signAuthToken(AGENT_1);
const agent2Token = signAuthToken(AGENT_2);
const universityToken = signAuthToken(UNIVERSITY);

describe('Applications API & RBAC', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(uploadPhotoToStorage).mockResolvedValue({
      url: 'https://example.supabase.co/storage/v1/object/public/student-photos/agents/test.png',
      storagePath: 'agents/test.png',
    });
  });

  it('scopes GET /api/applications strictly to the logged-in AGENT', async () => {
    mockPrisma.application.findMany.mockResolvedValueOnce([]);
    mockPrisma.application.count.mockResolvedValueOnce(0);
    mockPrisma.application.groupBy.mockResolvedValueOnce([]);

    const res = await request(app)
      .get('/api/applications')
      .set('Authorization', `Bearer ${agent1Token}`);

    expect(res.status).toBe(200);
    expect(mockPrisma.application.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ agentId: AGENT_1.sub }),
      })
    );
  });

  it('allows UNIVERSITY to view all applications across agents', async () => {
    mockPrisma.application.findMany.mockResolvedValueOnce([]);
    mockPrisma.application.count.mockResolvedValueOnce(0);
    mockPrisma.application.groupBy.mockResolvedValueOnce([]);

    const res = await request(app)
      .get('/api/applications?status=PENDING&search=Ayesha')
      .set('Authorization', `Bearer ${universityToken}`);

    expect(res.status).toBe(200);
    expect(mockPrisma.application.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.not.objectContaining({ agentId: expect.any(String) }),
      })
    );
  });

  it('blocks Agent 2 from viewing Agent 1 application (403 Forbidden)', async () => {
    mockPrisma.application.findUnique.mockResolvedValueOnce({
      id: APP_ID,
      agentId: AGENT_1.sub,
      firstName: 'Ayesha',
      lastName: 'Malik',
      email: 'ayesha@example.com',
      phone: '+92 300 1234567',
      pictureUrl: 'https://example.com/pic.png',
      status: 'PENDING',
      statusHistory: [],
    });

    const res = await request(app)
      .get(`/api/applications/${APP_ID}`)
      .set('Authorization', `Bearer ${agent2Token}`);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('blocks AGENT from updating application status (403 Forbidden)', async () => {
    const res = await request(app)
      .patch(`/api/applications/${APP_ID}/status`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .send({ status: 'ACCEPTED' });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('blocks UNIVERSITY from creating a student application (403 Forbidden)', async () => {
    const res = await request(app)
      .post('/api/applications')
      .set('Authorization', `Bearer ${universityToken}`)
      .field('firstName', 'Ali')
      .field('lastName', 'Raza')
      .field('email', 'ali@example.com')
      .field('phone', '+92 300 1234567');

    expect(res.status).toBe(403);
  });

  it('allows AGENT to create application with valid student photo upload', async () => {
    mockPrisma.$transaction.mockImplementationOnce(async (cb) =>
      cb({
        application: {
          create: vi.fn().mockResolvedValueOnce({
            id: APP_ID,
            firstName: 'Ayesha',
            lastName: 'Malik',
            email: 'ayesha@student.edu',
            phone: '+92 300 5550101',
            pictureUrl: 'https://example.supabase.co/storage/v1/object/public/student-photos/agents/test.png',
            status: 'PENDING',
            agentId: AGENT_1.sub,
            statusHistory: [],
          }),
        },
      })
    );

    // 1x1 PNG buffer
    const pngBuffer = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      'base64'
    );

    const res = await request(app)
      .post('/api/applications')
      .set('Authorization', `Bearer ${agent1Token}`)
      .field('firstName', 'Ayesha')
      .field('lastName', 'Malik')
      .field('email', 'ayesha@student.edu')
      .field('phone', '+92 300 5550101')
      .attach('picture', pngBuffer, { filename: 'student.png', contentType: 'image/png' });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.application.status).toBe('PENDING');
  });

  it('allows UNIVERSITY to update application status and log history', async () => {
    mockPrisma.application.findUnique.mockResolvedValueOnce({
      id: APP_ID,
      status: 'PENDING',
    });

    mockPrisma.$transaction.mockImplementationOnce(async (cb) =>
      cb({
        statusHistory: { create: mockPrisma.statusHistory.create },
        application: {
          update: vi.fn().mockResolvedValueOnce({
            id: APP_ID,
            status: 'ACCEPTED',
            statusHistory: [{ toStatus: 'ACCEPTED', note: 'Approved!' }],
          }),
        },
      })
    );

    const res = await request(app)
      .patch(`/api/applications/${APP_ID}/status`)
      .set('Authorization', `Bearer ${universityToken}`)
      .send({ status: 'ACCEPTED', note: 'Approved!' });

    expect(res.status).toBe(200);
    expect(res.body.data.application.status).toBe('ACCEPTED');
    expect(mockPrisma.statusHistory.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          applicationId: APP_ID,
          fromStatus: 'PENDING',
          toStatus: 'ACCEPTED',
          note: 'Approved!',
          changedById: UNIVERSITY.sub,
        }),
      })
    );
  });
});
