import { z } from 'zod';

const RESERVED_SLUGS = new Set([
  'api',
  'admin',
  'auth',
  'login',
  'register',
  'onboarding',
  'dashboard',
  'display',
  'track',
  'b',
  'health',
  'staff',
  'settings',
  'public',
]);

const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, 'Slug must be at least 2 characters')
  .max(80, 'Slug must be at most 80 characters')
  .regex(slugRegex, 'Slug may only contain lowercase letters, numbers, and hyphens')
  .refine((val) => !RESERVED_SLUGS.has(val), 'This URL slug is reserved');

const optionalText = (max) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .or(z.literal(''))
    .transform((val) => (val && val.trim().length > 0 ? val.trim() : null));

const isValidTimezone = (tz) => {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

export const onboardBusinessSchema = z.object({
  name: z
    .string({ required_error: 'Business name is required' })
    .trim()
    .min(2, 'Business name must be at least 2 characters')
    .max(160, 'Business name must be at most 160 characters'),
  slug: slugSchema.optional(),
  category: z
    .string({ required_error: 'Category is required' })
    .trim()
    .min(2, 'Category must be at least 2 characters')
    .max(80, 'Category must be at most 80 characters'),
  address: optionalText(255),
  timezone: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .default('UTC')
    .refine(isValidTimezone, 'Invalid IANA timezone'),
});

export const updateBusinessSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Business name must be at least 2 characters')
      .max(160, 'Business name must be at most 160 characters')
      .optional(),
    category: z
      .string()
      .trim()
      .min(2, 'Category must be at least 2 characters')
      .max(80, 'Category must be at most 80 characters')
      .optional(),
    address: optionalText(255),
    timezone: z
      .string()
      .trim()
      .min(1)
      .max(64)
      .refine(isValidTimezone, 'Invalid IANA timezone')
      .optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided to update',
  });

export const updateBusinessSettingsSchema = z
  .object({
    allowWalkIns: z.boolean().optional(),
    allowPublicJoin: z.boolean().optional(),
    requirePhone: z.boolean().optional(),
    maxActiveTokensPerDevice: z.coerce.number().int().min(1).max(10).optional(),
    tvChimeEnabled: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one setting must be provided to update',
  });
