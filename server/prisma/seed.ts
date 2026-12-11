import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export const DEFAULT_PLANS = [
  {
    code: 'FREE',
    name: 'Free',
    description: 'For small teams getting started with FlowSuite workspace essentials.',
    priceInr: 0,
    stripePriceId: null,
    maxSeats: 3,
    maxProjects: 2,
    maxApiRequestsPerMonth: 1000,
    entitlements: [] as string[],
    isActive: true,
  },
  {
    code: 'STARTER',
    name: 'Starter',
    description: 'For growing organizations scaling projects, clients, and team velocity.',
    priceInr: 499,
    stripePriceId: process.env.STRIPE_STARTER_PRICE_ID || 'price_starter_test_499',
    maxSeats: 10,
    maxProjects: 20,
    maxApiRequestsPerMonth: 10000,
    entitlements: [] as string[],
    isActive: true,
  },
  {
    code: 'PROFESSIONAL',
    name: 'Professional',
    description: 'Scale and full power with unlimited projects and advanced workspace analytics.',
    priceInr: 999,
    stripePriceId: process.env.STRIPE_PRO_PRICE_ID || 'price_pro_test_999',
    maxSeats: 50,
    maxProjects: null, // Unlimited
    maxApiRequestsPerMonth: 100000,
    entitlements: ['ADVANCED_ANALYTICS'],
    isActive: true,
  },
];

export async function seedPlans() {
  console.log('Seeding FlowSuite subscription plans (FREE, STARTER, PROFESSIONAL)...');

  for (const plan of DEFAULT_PLANS) {
    const upserted = await prisma.plan.upsert({
      where: { code: plan.code },
      update: {
        name: plan.name,
        description: plan.description,
        priceInr: plan.priceInr,
        stripePriceId: plan.stripePriceId,
        maxSeats: plan.maxSeats,
        maxProjects: plan.maxProjects,
        maxApiRequestsPerMonth: plan.maxApiRequestsPerMonth,
        entitlements: plan.entitlements,
        isActive: plan.isActive,
      },
      create: plan,
    });

    console.log(
      `  -> Upserted Plan: ${upserted.name} (${upserted.code}) | INR ${upserted.priceInr}/mo | Seats: ${upserted.maxSeats} | Projects: ${upserted.maxProjects ?? 'Unlimited'} | API Req/mo: ${upserted.maxApiRequestsPerMonth}`
    );
  }
}

async function main() {
  await seedPlans();
  console.log('Database seed completed successfully.');
}

main()
  .catch((error) => {
    console.error('Error seeding database:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
