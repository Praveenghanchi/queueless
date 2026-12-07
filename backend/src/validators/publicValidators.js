import { z } from 'zod';

const optionalPhone = z
  .string()
  .trim()
  .max(30, 'Phone number is too long')
  .regex(/^[+0-9()\-\s]*$/, 'Phone number contains invalid characters')
  .optional()
  .or(z.literal(''))
  .transform((val) => (val && val.trim().length > 0 ? val.trim() : null));

const optionalNotes = z
  .string()
  .trim()
  .max(300, 'Notes must be at most 300 characters')
  .optional()
  .or(z.literal(''))
  .transform((val) => (val && val.trim().length > 0 ? val.trim() : null));

export const publicJoinSchema = z.object({
  customerName: z
    .string({ required_error: 'Your name is required' })
    .trim()
    .min(1, 'Your name is required')
    .max(120, 'Name must be at most 120 characters'),
  customerPhone: optionalPhone,
  notes: optionalNotes,
});

export const qrQuerySchema = z.object({
  queueId: z.string().uuid('Invalid queue ID').optional(),
  target: z.enum(['join', 'display']).default('join'),
  format: z.enum(['json', 'png', 'svg']).default('json'),
});
