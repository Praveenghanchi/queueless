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
  .max(500, 'Notes must be at most 500 characters')
  .optional()
  .or(z.literal(''))
  .transform((val) => (val && val.trim().length > 0 ? val.trim() : null));

export const issueTokenSchema = z.object({
  customerName: z
    .string({ required_error: 'Customer name is required' })
    .trim()
    .min(1, 'Customer name is required')
    .max(120, 'Customer name must be at most 120 characters'),
  customerPhone: optionalPhone,
  notes: optionalNotes,
});
