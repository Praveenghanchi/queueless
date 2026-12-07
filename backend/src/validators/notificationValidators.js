import { z } from 'zod';

export const updateNotificationPreferencesSchema = z
  .object({
    notifyOnJoin: z.boolean().optional(),
    notifyWhenNext: z.boolean().optional(),
    notifyOnCall: z.boolean().optional(),
    channels: z
      .array(z.enum(['WEB_PUSH', 'SMS', 'WHATSAPP']))
      .min(1, 'At least one notification channel must be selected')
      .optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one preference must be provided',
  });

export const sendTestNotificationSchema = z.object({
  channel: z.enum(['SMS', 'WHATSAPP']),
  recipient: z
    .string({ required_error: 'Recipient phone number is required' })
    .trim()
    .min(6, 'Enter a valid phone number')
    .max(30)
    .regex(/^[+0-9()\-\s]+$/, 'Phone number contains invalid characters'),
  message: z
    .string()
    .trim()
    .min(3)
    .max(320)
    .default('Test alert from QueueLess: Your queue notifications are active!'),
});
