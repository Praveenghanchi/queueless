export const PLANS = Object.freeze({
  FREE: {
    id: 'FREE',
    name: 'Starter Free',
    priceMonthlyUsd: 0,
    description: 'Essential QR queues and TV display for small local shops.',
    limits: {
      maxQueues: 3,
      maxStaff: 5,
      monthlyAlerts: 25,
    },
    features: [
      'Up to 3 active queues',
      'Up to 5 team members',
      '25 trial SMS/WhatsApp alerts/mo',
      'QR code check-in & TV Display',
    ],
  },
  PRO: {
    id: 'PRO',
    name: 'Pro',
    priceMonthlyUsd: 19,
    description: 'Automated SMS & WhatsApp alerts plus analytics for growing clinics and salons.',
    limits: {
      maxQueues: 15,
      maxStaff: 25,
      monthlyAlerts: 500,
    },
    features: [
      'Up to 15 active queues',
      'Up to 25 team members',
      '500 SMS/WhatsApp alerts/mo',
      'Smart Wait Engine & Analytics',
    ],
  },
  BUSINESS: {
    id: 'BUSINESS',
    name: 'Business',
    priceMonthlyUsd: 49,
    description: 'High-volume multi-counter operations with expanded messaging quotas.',
    limits: {
      maxQueues: null,
      maxStaff: null,
      monthlyAlerts: 2500,
    },
    features: [
      'Unlimited active queues',
      'Unlimited team members',
      '2,500 SMS/WhatsApp alerts/mo',
      'Priority support & audit history',
    ],
  },
});

export function getPlanDefinition(planId) {
  return PLANS[planId] || PLANS.FREE;
}
