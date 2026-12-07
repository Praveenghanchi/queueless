import '../src/config/env.js';
import { prisma } from '../src/config/prisma.js';
import { generateRandomToken, hashPassword } from '../src/utils/crypto.js';
import { getBusinessDate } from '../src/utils/dateUtils.js';

const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD || 'AdminPass123!';
const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD || 'DemoPass123!';

async function upsertUser({ name, email, phone = null, password, isPlatformAdmin = false }) {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return existing;

  const passwordHash = await hashPassword(password);
  return prisma.user.create({
    data: {
      name,
      email,
      phone,
      passwordHash,
      isPlatformAdmin,
    },
  });
}

async function seedDemoBusiness({
  name,
  slug,
  category,
  address,
  timezone,
  owner,
  services,
}) {
  const existingBiz = await prisma.business.findUnique({ where: { slug } });
  if (existingBiz) {
    console.log(`Skipping existing business: ${slug}`);
    return existingBiz;
  }

  return prisma.$transaction(async (tx) => {
    const business = await tx.business.create({
      data: { name, slug, category, address, timezone },
    });

    await tx.businessMember.create({
      data: {
        businessId: business.id,
        userId: owner.id,
        role: 'OWNER',
        isActive: true,
      },
    });

    const branch = await tx.businessBranch.create({
      data: {
        businessId: business.id,
        name: 'Main Branch',
        slug: 'main',
        address,
        timezone,
        isDefault: true,
      },
    });

    await tx.businessSetting.create({ data: { businessId: business.id } });
    await tx.notificationPreference.create({ data: { businessId: business.id } });
    await tx.subscription.create({
      data: { businessId: business.id, plan: 'FREE', status: 'TRIALING' },
    });

    const createdQueues = [];
    for (const srvSpec of services) {
      const service = await tx.service.create({
        data: {
          businessId: business.id,
          branchId: branch.id,
          name: srvSpec.name,
          description: srvSpec.description,
          tokenPrefix: srvSpec.tokenPrefix,
          estimatedDuration: srvSpec.estimatedDuration,
        },
      });

      const queue = await tx.queue.create({
        data: {
          businessId: business.id,
          serviceId: service.id,
          branchId: branch.id,
          name: srvSpec.queueName,
        },
      });

      createdQueues.push({ service, queue });
    }

    await tx.auditLog.create({
      data: {
        businessId: business.id,
        actorUserId: owner.id,
        action: 'BUSINESS_ONBOARDED',
        entityType: 'Business',
        entityId: business.id,
        metadata: { seeded: true, slug },
      },
    });

    return { business, createdQueues };
  });
}

async function main() {
  console.log('Seeding QueueLess database...');

  const adminUser = await upsertUser({
    name: 'Platform Administrator',
    email: 'admin@queueless.local',
    password: ADMIN_PASSWORD,
    isPlatformAdmin: true,
  });

  const dentalOwner = await upsertUser({
    name: 'Dr. Sarah Chen',
    email: 'owner@sunrisedental.local',
    phone: '+1 555 010 1000',
    password: DEMO_PASSWORD,
  });

  const dentalManager = await upsertUser({
    name: 'Marcus Vance',
    email: 'manager@sunrisedental.local',
    phone: '+1 555 010 1001',
    password: DEMO_PASSWORD,
  });

  const dentalStaff1 = await upsertUser({
    name: 'Elena Rostova',
    email: 'staff1@sunrisedental.local',
    phone: '+1 555 010 1002',
    password: DEMO_PASSWORD,
  });

  const dentalStaff2 = await upsertUser({
    name: 'Devon Brooks',
    email: 'staff2@sunrisedental.local',
    phone: '+1 555 010 1003',
    password: DEMO_PASSWORD,
  });

  const dentalResult = await seedDemoBusiness({
    name: 'Sunrise Dental Clinic',
    slug: 'sunrise-dental',
    category: 'Clinic / Healthcare',
    address: '420 Oakwood Ave, Suite 100',
    timezone: 'America/New_York',
    owner: dentalOwner,
    services: [
      {
        name: 'General Checkup',
        description: 'Routine dental consultation and exam',
        tokenPrefix: 'A',
        estimatedDuration: 15,
        queueName: 'Reception Desk 1',
      },
      {
        name: 'Dental Hygiene',
        description: 'Cleaning and preventive care',
        tokenPrefix: 'B',
        estimatedDuration: 20,
        queueName: 'Hygiene Chair 1',
      },
    ],
  });

  // Add staff members & sample tokens only if Sunrise Dental was freshly created
  if (dentalResult?.createdQueues) {
    const { business, createdQueues } = dentalResult;
    const receptionQueue = createdQueues[0].queue;
    const hygieneQueue = createdQueues[1].queue;

    const mgrMember = await prisma.businessMember.create({
      data: { businessId: business.id, userId: dentalManager.id, role: 'MANAGER' },
    });
    const staff1Member = await prisma.businessMember.create({
      data: { businessId: business.id, userId: dentalStaff1.id, role: 'STAFF' },
    });
    const staff2Member = await prisma.businessMember.create({
      data: { businessId: business.id, userId: dentalStaff2.id, role: 'STAFF' },
    });

    await prisma.staffAssignment.createMany({
      data: [
        {
          businessId: business.id,
          businessMemberId: staff1Member.id,
          queueId: receptionQueue.id,
          counterLabel: 'Desk 1',
        },
        {
          businessId: business.id,
          businessMemberId: staff2Member.id,
          queueId: receptionQueue.id,
          counterLabel: 'Desk 2',
        },
        {
          businessId: business.id,
          businessMemberId: mgrMember.id,
          queueId: hygieneQueue.id,
          counterLabel: 'Chair B',
        },
      ],
    });

    // Seed today's session with realistic tokens (2 completed, 1 serving, 2 waiting)
    const now = new Date();
    const { dateValue: todayDate } = getBusinessDate(business.timezone, now);
    const session = await prisma.queueSession.create({
      data: {
        businessId: business.id,
        queueId: receptionQueue.id,
        sessionDate: todayDate,
        status: 'OPEN',
        lastSequence: 5,
      },
    });

    const min = 60 * 1000;
    const sampleTokens = [
      {
        seq: 1,
        code: 'A-001',
        name: 'Jordan Lee',
        status: 'COMPLETED',
        isManual: false,
        staffId: staff1Member.id,
        joinedAt: new Date(now.getTime() - 45 * min),
        calledAt: new Date(now.getTime() - 40 * min),
        serviceStartedAt: new Date(now.getTime() - 38 * min),
        completedAt: new Date(now.getTime() - 24 * min),
      },
      {
        seq: 2,
        code: 'A-002',
        name: 'Priya Patel',
        status: 'COMPLETED',
        isManual: true,
        staffId: staff2Member.id,
        joinedAt: new Date(now.getTime() - 35 * min),
        calledAt: new Date(now.getTime() - 30 * min),
        serviceStartedAt: new Date(now.getTime() - 28 * min),
        completedAt: new Date(now.getTime() - 16 * min),
      },
      {
        seq: 3,
        code: 'A-003',
        name: 'Carlos Rivera',
        status: 'SERVING',
        isManual: false,
        staffId: staff1Member.id,
        joinedAt: new Date(now.getTime() - 18 * min),
        calledAt: new Date(now.getTime() - 9 * min),
        serviceStartedAt: new Date(now.getTime() - 7 * min),
        completedAt: null,
      },
      {
        seq: 4,
        code: 'A-004',
        name: 'Hannah Kim',
        status: 'WAITING',
        isManual: false,
        staffId: null,
        joinedAt: new Date(now.getTime() - 10 * min),
        calledAt: null,
        serviceStartedAt: null,
        completedAt: null,
      },
      {
        seq: 5,
        code: 'A-005',
        name: 'Liam Carter',
        status: 'WAITING',
        isManual: true,
        staffId: null,
        joinedAt: new Date(now.getTime() - 4 * min),
        calledAt: null,
        serviceStartedAt: null,
        completedAt: null,
      },
    ];

    for (const item of sampleTokens) {
      const tok = await prisma.token.create({
        data: {
          businessId: business.id,
          sessionId: session.id,
          sequenceNumber: item.seq,
          tokenCode: item.code,
          trackingToken: generateRandomToken(24),
          customerName: item.name,
          status: item.status,
          isManual: item.isManual,
          assignedStaffId: item.staffId,
          joinedAt: item.joinedAt,
          calledAt: item.calledAt,
          serviceStartedAt: item.serviceStartedAt,
          completedAt: item.completedAt,
        },
      });

      await prisma.tokenEvent.create({
        data: {
          businessId: business.id,
          tokenId: tok.id,
          previousStatus: null,
          newStatus: item.status,
          metadata: { seeded: true },
        },
      });
    }
  }

  const hairOwner = await upsertUser({
    name: 'Samira Al-Mansoor',
    email: 'owner@metrohair.local',
    phone: '+1 555 020 2000',
    password: DEMO_PASSWORD,
  });

  await seedDemoBusiness({
    name: 'Metro Hair Studio',
    slug: 'metro-hair',
    category: 'Salon & Spa',
    address: '88 Market Street',
    timezone: 'UTC',
    owner: hairOwner,
    services: [
      {
        name: 'Express Haircut',
        description: 'Quick wash, cut, and style',
        tokenPrefix: 'H',
        estimatedDuration: 15,
        queueName: 'Main Styling Floor',
      },
    ],
  });

  console.log('Seed complete.');
  console.log(`Platform Admin: ${adminUser.email}`);
  console.log('Demo Business 1: /b/sunrise-dental (owner@sunrisedental.local, staff1@sunrisedental.local)');
  console.log('Demo Business 2: /b/metro-hair (owner@metrohair.local)');
}

main()
  .catch((err) => {
    console.error('Seed error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
