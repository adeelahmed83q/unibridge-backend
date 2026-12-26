import { Router } from 'express';
import { prisma } from '../../config/prisma';

const router = Router();

router.get('/', async (_req, res) => {
  let databaseStatus: 'connected' | 'unreachable' = 'connected';
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    databaseStatus = 'unreachable';
  }

  const healthy = databaseStatus === 'connected';
  res.status(healthy ? 200 : 503).json({
    status: healthy ? 'ok' : 'degraded',
    service: 'unibridge-api',
    database: databaseStatus,
    timestamp: new Date().toISOString(),
  });
});

export default router;
