import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';

export interface AuditEntryInput {
  organizationId: string;
  actorId?: string | null;
  actorEmail: string;
  actorRole: string;
  action: string;
  targetType?: string | null;
  targetId?: string | null;
  details: string;
  metadata?: Record<string, unknown>;
}

export async function writeAuditLog(
  input: AuditEntryInput,
  tx?: Prisma.TransactionClient
) {
  const client = tx || prisma;
  return client.auditLog.create({
    data: {
      organizationId: input.organizationId,
      actorId: input.actorId || null,
      actorEmail: input.actorEmail,
      actorRole: input.actorRole,
      action: input.action,
      targetType: input.targetType || null,
      targetId: input.targetId || null,
      details: input.details,
      metadata: (input.metadata || {}) as Prisma.InputJsonValue,
    },
  });
}

export async function listAuditLogs(params: {
  organizationId: string;
  page?: number;
  limit?: number;
  search?: string;
  action?: string;
}) {
  const page = Math.max(1, params.page || 1);
  const limit = Math.min(100, Math.max(1, params.limit || 20));
  const skip = (page - 1) * limit;

  const where: Prisma.AuditLogWhereInput = {
    organizationId: params.organizationId,
  };

  if (params.action && params.action !== 'ALL') {
    where.action = { contains: params.action, mode: 'insensitive' };
  }

  if (params.search && params.search.trim().length > 0) {
    const q = params.search.trim();
    where.OR = [
      { actorEmail: { contains: q, mode: 'insensitive' } },
      { action: { contains: q, mode: 'insensitive' } },
      { details: { contains: q, mode: 'insensitive' } },
      { targetType: { contains: q, mode: 'insensitive' } },
    ];
  }

  const [items, total, distinctActions] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where: { organizationId: params.organizationId },
      select: { action: true },
      distinct: ['action'],
      orderBy: { action: 'asc' },
    }),
  ]);

  return {
    items,
    availableActions: distinctActions.map((d) => d.action),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  if (raw.includes('"') || raw.includes(',') || raw.includes('\n') || raw.includes('\r')) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

export async function exportAuditLogsCsv(organizationId: string): Promise<string> {
  const logs = await prisma.auditLog.findMany({
    where: { organizationId },
    orderBy: { createdAt: 'desc' },
    take: 2000,
  });

  const headers = [
    'Timestamp (UTC)',
    'Action',
    'Actor Email',
    'Actor Role',
    'Target Type',
    'Target ID',
    'Details',
  ];

  const rows = logs.map((entry) => [
    entry.createdAt.toISOString(),
    entry.action,
    entry.actorEmail,
    entry.actorRole,
    entry.targetType || '',
    entry.targetId || '',
    entry.details,
  ]);

  return [headers, ...rows]
    .map((row) => row.map(escapeCsvCell).join(','))
    .join('\r\n');
}
