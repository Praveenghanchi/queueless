import { z } from 'zod';

const optionalPhone = z
  .string()
  .trim()
  .max(30, 'Phone number is too long')
  .regex(/^[+0-9()\-\s]*$/, 'Phone number contains invalid characters')
  .optional()
  .or(z.literal(''))
  .transform((val) => (val && val.trim().length > 0 ? val.trim() : null));

export const createStaffMemberSchema = z.object({
  name: z
    .string({ required_error: 'Name is required' })
    .trim()
    .min(2, 'Name must be at least 2 characters')
    .max(120, 'Name must be at most 120 characters'),
  email: z
    .string({ required_error: 'Email is required' })
    .trim()
    .toLowerCase()
    .email('Please provide a valid email address')
    .max(255),
  phone: optionalPhone,
  password: z
    .string({ required_error: 'Temporary password is required' })
    .min(8, 'Password must be at least 8 characters')
    .max(128)
    .regex(/[A-Za-z]/, 'Password must include at least one letter')
    .regex(/[0-9]/, 'Password must include at least one number'),
  role: z.enum(['MANAGER', 'STAFF']).default('STAFF'),
  queueIds: z.array(z.string().uuid('Invalid queue ID')).optional().default([]),
  counterLabel: z
    .string()
    .trim()
    .max(60)
    .optional()
    .or(z.literal(''))
    .transform((val) => (val && val.trim().length > 0 ? val.trim() : null)),
});

export const updateStaffMemberSchema = z
  .object({
    role: z.enum(['MANAGER', 'STAFF']).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided to update',
  });

export const updateStaffAssignmentsSchema = z.object({
  assignments: z
    .array(
      z.object({
        queueId: z.string().uuid('Invalid queue ID'),
        counterLabel: z
          .string()
          .trim()
          .max(60)
          .optional()
          .or(z.literal(''))
          .transform((val) => (val && val.trim().length > 0 ? val.trim() : null)),
      }),
    )
    .max(50),
});
