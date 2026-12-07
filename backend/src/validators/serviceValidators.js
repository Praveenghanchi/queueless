import { z } from 'zod';

const optionalDescription = z
  .string()
  .trim()
  .max(500, 'Description must be at most 500 characters')
  .optional()
  .or(z.literal(''))
  .transform((val) => (val && val.trim().length > 0 ? val.trim() : null));

const tokenPrefixSchema = z
  .string({ required_error: 'Token prefix is required' })
  .trim()
  .toUpperCase()
  .min(1, 'Token prefix must be 1 to 6 characters')
  .max(6, 'Token prefix must be 1 to 6 characters')
  .regex(/^[A-Z0-9]+$/, 'Token prefix may only contain letters and numbers');

export const createServiceSchema = z.object({
  name: z
    .string({ required_error: 'Service name is required' })
    .trim()
    .min(2, 'Service name must be at least 2 characters')
    .max(120, 'Service name must be at most 120 characters'),
  description: optionalDescription,
  tokenPrefix: tokenPrefixSchema,
  estimatedDuration: z.coerce
    .number()
    .int('Estimated duration must be a whole number of minutes')
    .min(1, 'Estimated duration must be at least 1 minute')
    .max(480, 'Estimated duration must be at most 480 minutes')
    .default(10),
  branchId: z.string().uuid('Invalid branch ID').optional(),
});

export const updateServiceSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Service name must be at least 2 characters')
      .max(120, 'Service name must be at most 120 characters')
      .optional(),
    description: optionalDescription,
    tokenPrefix: tokenPrefixSchema.optional(),
    estimatedDuration: z.coerce
      .number()
      .int('Estimated duration must be a whole number of minutes')
      .min(1, 'Estimated duration must be at least 1 minute')
      .max(480, 'Estimated duration must be at most 480 minutes')
      .optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided to update',
  });
