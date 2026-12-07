import '../src/config/env.js';
import { prisma } from '../src/config/prisma.js';
import { hashPassword } from '../src/utils/crypto.js';

async function main() {
  const name = (process.env.ADMIN_NAME || 'Platform Administrator').trim();
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';

  if (!email || !email.includes('@')) {
    console.error('ADMIN_EMAIL environment variable is required and must be valid.');
    process.exit(1);
  }

  if (password.length < 8) {
    console.error('ADMIN_PASSWORD environment variable must be at least 8 characters.');
    process.exit(1);
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  const passwordHash = await hashPassword(password);

  if (existing) {
    await prisma.user.update({
      where: { id: existing.id },
      data: {
        name,
        passwordHash,
        isPlatformAdmin: true,
      },
    });
    console.log(`Updated existing user as Platform Admin: ${email}`);
  } else {
    await prisma.user.create({
      data: {
        name,
        email,
        passwordHash,
        isPlatformAdmin: true,
      },
    });
    console.log(`Created Platform Admin user: ${email}`);
  }
}

main()
  .catch((err) => {
    console.error('Failed to provision Platform Admin:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
