import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';

const EXPECTED_MODELS = [
  'User',
  'Organization',
  'Membership',
  'Invite',
  'Plan',
  'Subscription',
  'UsageCounter',
  'Project',
  'Task',
  'Customer',
  'AuditLog',
];

const TENANT_SCOPED_MODELS = [
  'Membership',
  'Invite',
  'Subscription',
  'UsageCounter',
  'Project',
  'Task',
  'Customer',
  'AuditLog',
];

async function verify() {
  const actualModels = Object.keys(Prisma.ModelName);
  const missingModels = EXPECTED_MODELS.filter((m) => !actualModels.includes(m));
  if (missingModels.length > 0) {
    throw new Error(`Missing Prisma models: ${missingModels.join(', ')}`);
  }

  // Verify single-organization constraint (FR-13): Membership.userId must be unique
  const membershipModel = Prisma.dmmf.datamodel.models.find((m) => m.name === 'Membership');
  const userIdField = membershipModel?.fields.find((f) => f.name === 'userId');
  if (!userIdField?.isUnique) {
    throw new Error('FR-13 violation: Membership.userId must have a @unique constraint');
  }

  // Verify every tenant-scoped model carries a required organizationId foreign key
  for (const modelName of TENANT_SCOPED_MODELS) {
    const model = Prisma.dmmf.datamodel.models.find((m) => m.name === modelName);
    const orgField = model?.fields.find((f) => f.name === 'organizationId');
    if (!orgField || !orgField.isRequired) {
      throw new Error(`Multi-tenancy violation: ${modelName} is missing required organizationId`);
    }
  }

  // Verify PostgreSQL tables & indexes exist in the live database
  const pgTables = await prisma.$queryRaw<Array<{ tablename: string }>>`
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
      AND tablename NOT LIKE '_prisma%'
    ORDER BY tablename ASC;
  `;

  const pgIndexes = await prisma.$queryRaw<Array<{ tablename: string; indexname: string }>>`
    SELECT tablename, indexname
    FROM pg_indexes
    WHERE schemaname = 'public'
      AND indexname LIKE '%organizationId%'
    ORDER BY tablename ASC, indexname ASC;
  `;

  const plans = await prisma.plan.findMany({
    orderBy: { priceInr: 'asc' },
    select: {
      code: true,
      priceInr: true,
      maxSeats: true,
      maxProjects: true,
      maxApiRequestsPerMonth: true,
      entitlements: true,
    },
  });

  console.log(
    JSON.stringify(
      {
        prismaModelsVerified: actualModels.length,
        singleOrgUniqueUserId: userIdField.isUnique,
        tenantScopedModelsVerified: TENANT_SCOPED_MODELS.length,
        postgresTablesCount: pgTables.length,
        postgresTables: pgTables.map((t) => t.tablename),
        organizationIdIndexesCount: pgIndexes.length,
        seededPlans: plans,
      },
      null,
      2
    )
  );
}

verify()
  .catch((err) => {
    console.error('[SchemaVerifyError]', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
