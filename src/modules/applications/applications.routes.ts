import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.middleware';
import { uploadStudentPhoto } from '../../middleware/upload.middleware';
import { validate } from '../../middleware/validate.middleware';
import {
  changeStatus,
  create,
  getOne,
  list,
  remove,
  update,
} from './applications.controller';
import {
  applicationIdParamsSchema,
  createApplicationSchema,
  listApplicationsQuerySchema,
  updateApplicationSchema,
  updateStatusSchema,
} from './applications.schema';

const router = Router();

// All application routes require authentication
router.use(authenticate);

// Shared read routes (automatically scoped by role inside service)
router.get('/', validate({ query: listApplicationsQuerySchema }), list);
router.get('/:id', validate({ params: applicationIdParamsSchema }), getOne);

// Agent-only creation & editing
router.post(
  '/',
  requireRole('AGENT'),
  uploadStudentPhoto,
  validate({ body: createApplicationSchema }),
  create
);

router.patch(
  '/:id',
  requireRole('AGENT'),
  validate({ params: applicationIdParamsSchema }),
  uploadStudentPhoto,
  validate({ body: updateApplicationSchema }),
  update
);

router.delete(
  '/:id',
  requireRole('AGENT'),
  validate({ params: applicationIdParamsSchema }),
  remove
);

// University-only status transition
router.patch(
  '/:id/status',
  requireRole('UNIVERSITY'),
  validate({ params: applicationIdParamsSchema, body: updateStatusSchema }),
  changeStatus
);

export default router;
