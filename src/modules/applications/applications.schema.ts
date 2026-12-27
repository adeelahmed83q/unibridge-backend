import { z } from 'zod';

export const APPLICATION_STATUSES = [
  'PENDING',
  'UNDER_REVIEW',
  'ACCEPTED',
  'REJECTED',
] as const;

export const applicationIdParamsSchema = z.object({
  id: z.string().uuid('Invalid application ID format'),
});

export const createApplicationSchema = z.object({
  firstName: z
    .string()
    .trim()
    .min(2, 'First name must be at least 2 characters')
    .max(60, 'First name must be at most 60 characters'),
  lastName: z
    .string()
    .trim()
    .min(2, 'Last name must be at least 2 characters')
    .max(60, 'Last name must be at most 60 characters'),
  email: z.string().trim().toLowerCase().email('Please enter a valid student email address'),
  phone: z
    .string()
    .trim()
    .min(7, 'Phone number must be at least 7 characters')
    .max(25, 'Phone number must be at most 25 characters')
    .regex(/^[+\d\s()-]+$/, 'Phone number contains invalid characters'),
});

// All fields are optional here so picture-only PATCH updates pass validation;
// the service ensures at least one field or a new file is provided.
export const updateApplicationSchema = createApplicationSchema.partial();

export const updateStatusSchema = z.object({
  status: z.enum(APPLICATION_STATUSES, {
    errorMap: () => ({ message: 'Status must be PENDING, UNDER_REVIEW, ACCEPTED, or REJECTED' }),
  }),
  note: z
    .string()
    .trim()
    .max(500, 'Status note must be at most 500 characters')
    .optional(),
});

export const listApplicationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  search: z.string().trim().max(100).optional(),
  status: z.enum(APPLICATION_STATUSES).optional(),
  agentId: z.string().uuid('Invalid agent ID format').optional(),
  sortBy: z.enum(['createdAt', 'firstName', 'status']).default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

export type CreateApplicationInput = z.infer<typeof createApplicationSchema>;
export type UpdateApplicationInput = z.infer<typeof updateApplicationSchema>;
export type UpdateStatusInput = z.infer<typeof updateStatusSchema>;
export type ListApplicationsQuery = z.infer<typeof listApplicationsQuerySchema>;
