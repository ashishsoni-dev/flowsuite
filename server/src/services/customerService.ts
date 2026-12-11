import { CustomerStatus } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { AppError } from '../utils/AppError';
import { AuthenticatedUser } from '../middleware/authMiddleware';
import { writeAuditLog } from './auditService';

export interface CustomerInput {
  companyName: string;
  contactName: string;
  contactEmail: string;
  phone?: string | null;
  status?: CustomerStatus;
  notes?: string | null;
}

export async function listCustomers(orgId: string, search?: string) {
  return prisma.customer.findMany({
    where: {
      organizationId: orgId,
      ...(search
        ? {
            OR: [
              { companyName: { contains: search, mode: 'insensitive' } },
              { contactName: { contains: search, mode: 'insensitive' } },
              { contactEmail: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    },
    include: {
      _count: { select: { projects: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
}

export async function createCustomer(actor: AuthenticatedUser, input: CustomerInput) {
  const customer = await prisma.customer.create({
    data: {
      organizationId: actor.organizationId,
      companyName: input.companyName.trim(),
      contactName: input.contactName.trim(),
      contactEmail: input.contactEmail.trim().toLowerCase(),
      phone: input.phone?.trim() || null,
      status: input.status || 'ACTIVE',
      notes: input.notes?.trim() || null,
    },
    include: {
      _count: { select: { projects: true } },
    },
  });

  await writeAuditLog({
    organizationId: actor.organizationId,
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'CUSTOMER_CREATED',
    targetType: 'CUSTOMER',
    targetId: customer.id,
    details: `Created customer "${customer.companyName}" (${customer.contactEmail})`,
  });

  return customer;
}

export async function updateCustomer(
  actor: AuthenticatedUser,
  customerId: string,
  input: Partial<CustomerInput>
) {
  const existing = await prisma.customer.findFirst({
    where: { id: customerId, organizationId: actor.organizationId },
  });
  if (!existing) {
    throw AppError.notFound('Customer not found in this workspace.');
  }

  const updated = await prisma.customer.update({
    where: { id: existing.id },
    data: {
      ...(input.companyName !== undefined ? { companyName: input.companyName.trim() } : {}),
      ...(input.contactName !== undefined ? { contactName: input.contactName.trim() } : {}),
      ...(input.contactEmail !== undefined
        ? { contactEmail: input.contactEmail.trim().toLowerCase() }
        : {}),
      ...(input.phone !== undefined ? { phone: input.phone?.trim() || null } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.notes !== undefined ? { notes: input.notes?.trim() || null } : {}),
    },
    include: {
      _count: { select: { projects: true } },
    },
  });

  await writeAuditLog({
    organizationId: actor.organizationId,
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'CUSTOMER_UPDATED',
    targetType: 'CUSTOMER',
    targetId: updated.id,
    details: `Updated customer "${updated.companyName}"`,
  });

  return updated;
}

export async function deleteCustomer(actor: AuthenticatedUser, customerId: string) {
  const existing = await prisma.customer.findFirst({
    where: { id: customerId, organizationId: actor.organizationId },
  });
  if (!existing) {
    throw AppError.notFound('Customer not found in this workspace.');
  }

  await prisma.customer.delete({ where: { id: existing.id } });

  await writeAuditLog({
    organizationId: actor.organizationId,
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'CUSTOMER_DELETED',
    targetType: 'CUSTOMER',
    targetId: existing.id,
    details: `Deleted customer "${existing.companyName}"`,
  });

  return { id: existing.id };
}
