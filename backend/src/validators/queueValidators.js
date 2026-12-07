import { z } from 'zod';

const optionalMaxCapacity = z
  .union([z.coerce.number().int().min(1).max(5000), z.literal(''), z.null()])
  .optional()
  .transform((val) => (val === '' || val === undefined || val === null ? null : Number(val)));

export const createQueueSchema = z.object({
  serviceId: z.string({ required_error: 'Service ID is required' }).uuid('Invalid service ID'),
  name: z
    .string({ required_error: 'Queue name is required' })
    .trim()
    .min(2, 'Queue name must be at least 2 characters')
    .max(120, 'Queue name must be at most 120 characters'),
  maxCapacity: optionalMaxCapacity,
  branchId: z.string().uuid('Invalid branch ID').optional(),
});

export const updateQueueSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Queue name must be at least 2 characters')
      .max(120, 'Queue name must be at most 120 characters')
      .optional(),
    maxCapacity: optionalMaxCapacity,
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided to update',
  });

export const updateQueueSessionStatusSchema = z.object({
  status: z.enum(['OPEN', 'PAUSED', 'CLOSED'], {
    required_error: 'Session status must be OPEN, PAUSED, or CLOSED',
  }),
});
