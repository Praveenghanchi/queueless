import { z } from 'zod';

export const checkoutPlanSchema = z.object({
  plan: z.enum(['PRO', 'BUSINESS'], {
    required_error: 'Please select PRO or BUSINESS plan',
  }),
});
