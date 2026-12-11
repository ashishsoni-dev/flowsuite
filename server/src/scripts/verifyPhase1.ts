import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';

async function runPhase1Gate() {
const models = Object.keys(Prisma.ModelName);
if (models.length !== 11) {
 throw new Error(`Expected 11 Prisma models, found ${models.length}`);
}

const plans = await prisma.plan.findMany({
 orderBy: { priceInr: 'asc' },
 select: { code: true, priceInr: true, maxSeats: true, maxProjects: true, maxApiRequestsPerMonth: true },
});

if (plans.length !== 3) {
 throw new Error(`Expected 3 seeded plans, found ${plans.length}`);
}

console.log(
 JSON.stringify(
   {
     phase: 'Phase 1',
     status: 'READY_FOR_PHASE_2',
     modelCount: models.length,
     plansCount: plans.length,
     plans,
   },
   null,
   2
 )
);
}

runPhase1Gate()
.catch((err) => {
 console.error('[Phase1GateError]', err);
 process.exit(1);
})
.finally(async () => {
 await prisma.$disconnect();
});
