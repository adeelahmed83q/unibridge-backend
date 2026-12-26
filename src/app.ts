import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import morgan from 'morgan';
import { allowedOrigins, env } from './config/env';
import { errorHandler, notFoundHandler } from './middleware/error.middleware';
import applicationsRoutes from './modules/applications/applications.routes';
import authRoutes from './modules/auth/auth.routes';
import healthRoutes from './modules/health/health.routes';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        // Allow server-to-server, curl, and Postman requests without Origin header
        if (!origin) {
          callback(null, true);
          return;
        }
        if (allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        // Allow Vercel preview deployments when configured via wildcard pattern
        if (origin.endsWith('.vercel.app') && allowedOrigins.some((o) => o.endsWith('.vercel.app'))) {
          callback(null, true);
          return;
        }
        callback(new Error(`Origin ${origin} is not allowed by CORS`));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    })
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));
  app.use(cookieParser());

  if (env.NODE_ENV !== 'test') {
    app.use(morgan(env.NODE_ENV === 'production' ? 'combined' : 'dev'));
  }

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => env.NODE_ENV === 'test',
    message: {
      success: false,
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many authentication attempts. Please try again shortly.',
      },
    },
  });

  app.get('/', (_req, res) => {
    res.json({
      service: 'UniBridge API',
      status: 'running',
      version: '1.0.0',
      docs: '/api/docs',
      health: '/api/health',
    });
  });

  app.get('/api/docs', (_req, res) => {
    res.json({
      openapi: '3.0.3',
      info: {
        title: 'UniBridge University & Educational Agent Portal API',
        version: '1.0.0',
        description:
          'REST API powering Educational Agent student submissions and University admissions review workflows.',
      },
      paths: {
        '/api/health': { get: { summary: 'Health & database connectivity check' } },
        '/api/auth/register': { post: { summary: 'Register a new Educational Agent account' } },
        '/api/auth/login': { post: { summary: 'Authenticate Agent or University user' } },
        '/api/auth/logout': { post: { summary: 'Clear authentication cookie' } },
        '/api/auth/me': { get: { summary: 'Get authenticated user profile' } },
        '/api/applications': {
          get: {
            summary:
              'List student applications (Agent sees own; University sees all with Agent Name, search, status filter, pagination)',
          },
          post: {
            summary: 'Submit new student application with picture upload (AGENT only, multipart/form-data)',
          },
        },
        '/api/applications/{id}': {
          get: { summary: 'Get student application details & status history' },
          patch: { summary: 'Edit student application details and/or photo (AGENT owner only)' },
          delete: { summary: 'Delete student application (AGENT owner only)' },
        },
        '/api/applications/{id}/status': {
          patch: {
            summary: 'Update application status & append audit trail note (UNIVERSITY only)',
          },
        },
      },
    });
  });

  app.use('/api/health', healthRoutes);
  app.use('/api/auth', authLimiter, authRoutes);
  app.use('/api/applications', applicationsRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

const app = createApp();
export default app;
