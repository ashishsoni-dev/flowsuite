import { ProjectStatus } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { AppError } from '../utils/AppError';
import { AuthenticatedUser } from '../middleware/authMiddleware';
import { writeAuditLog } from './auditService';

export interface ProjectInput {
  name: string;
  description?: string | null;
  status?: ProjectStatus;
  customerId?: string | null;
  assigneeIds?: string[];
}

export async function listProjects(actor: AuthenticatedUser, status?: ProjectStatus) {
  const isMember = actor.role === 'MEMBER';

  const projects = await prisma.project.findMany({
    where: {
      organizationId: actor.organizationId,
      ...(status ? { status } : {}),
      ...(isMember
        ? {
            assignedUsers: {
              some: { id: actor.id },
            },
          }
        : {}),
    },
    include: {
      customer: { select: { id: true, companyName: true } },
      assignedUsers: { select: { id: true, fullName: true, email: true } },
      tasks: { select: { id: true, status: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  return projects.map((p) => {
    const totalTasks = p.tasks.length;
    const completedTasks = p.tasks.filter((t) => t.status === 'DONE').length;
    const { tasks: _tasks, ...rest } = p;
    return {
      ...rest,
      taskStats: {
        total: totalTasks,
        completed: completedTasks,
        progressPercent: totalTasks === 0 ? 0 : Math.round((completedTasks / totalTasks) * 100),
      },
    };
  });
}

export async function createProject(actor: AuthenticatedUser, input: ProjectInput) {
  return prisma.$transaction(async (tx) => {
    const subscription = await tx.subscription.findUnique({
      where: { organizationId: actor.organizationId },
      include: { plan: true },
    });

    if (!subscription) {
      throw AppError.badRequest('Active workspace subscription not found.');
    }

    const currentProjectCount = await tx.project.count({
      where: {
        organizationId: actor.organizationId,
        status: { not: 'ARCHIVED' },
      },
    });

    if (
      subscription.plan.maxProjects !== null &&
      currentProjectCount >= subscription.plan.maxProjects
    ) {
      throw AppError.planLimitExceeded(
        `Your ${subscription.plan.name} plan allows up to ${subscription.plan.maxProjects} active projects. Upgrade your plan in Billing to create more.`,
        {
          currentCount: currentProjectCount,
          maxAllowed: subscription.plan.maxProjects,
          planCode: subscription.plan.code,
        }
      );
    }

    if (input.customerId) {
      const customer = await tx.customer.findFirst({
        where: { id: input.customerId, organizationId: actor.organizationId },
      });
      if (!customer) {
        throw AppError.badRequest('Selected customer does not belong to this workspace.');
      }
    }

    const validAssigneeIds = await filterValidOrgMemberIds(
      tx,
      actor.organizationId,
      input.assigneeIds || []
    );

    const created = await tx.project.create({
      data: {
        organizationId: actor.organizationId,
        name: input.name.trim(),
        description: input.description?.trim() || null,
        status: input.status || 'PLANNING',
        customerId: input.customerId || null,
        ...(validAssigneeIds.length > 0
          ? { assignedUsers: { connect: validAssigneeIds.map((id) => ({ id })) } }
          : {}),
      },
      include: {
        customer: { select: { id: true, companyName: true } },
        assignedUsers: { select: { id: true, fullName: true, email: true } },
      },
    });

    await tx.usageCounter.upsert({
      where: { organizationId: actor.organizationId },
      update: { projectsUsed: currentProjectCount + 1 },
      create: {
        organizationId: actor.organizationId,
        periodKey: new Date().toISOString().slice(0, 7),
        projectsUsed: currentProjectCount + 1,
      },
    });

    await writeAuditLog(
      {
        organizationId: actor.organizationId,
        actorId: actor.id,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: 'PROJECT_CREATED',
        targetType: 'PROJECT',
        targetId: created.id,
        details: `Created project "${created.name}"`,
      },
      tx
    );

    return {
      ...created,
      taskStats: { total: 0, completed: 0, progressPercent: 0 },
    };
  });
}

export async function updateProject(
  actor: AuthenticatedUser,
  projectId: string,
  input: Partial<ProjectInput>
) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.project.findFirst({
      where: { id: projectId, organizationId: actor.organizationId },
    });
    if (!existing) {
      throw AppError.notFound('Project not found in this workspace.');
    }

    if (input.customerId) {
      const customer = await tx.customer.findFirst({
        where: { id: input.customerId, organizationId: actor.organizationId },
      });
      if (!customer) {
        throw AppError.badRequest('Selected customer does not belong to this workspace.');
      }
    }

    let assigneeUpdate: { set: Array<{ id: string }> } | undefined;
    if (input.assigneeIds !== undefined) {
      const validIds = await filterValidOrgMemberIds(
        tx,
        actor.organizationId,
        input.assigneeIds
      );
      assigneeUpdate = { set: validIds.map((id) => ({ id })) };
    }

    const updated = await tx.project.update({
      where: { id: existing.id },
      data: {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.description !== undefined
          ? { description: input.description?.trim() || null }
          : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.customerId !== undefined ? { customerId: input.customerId || null } : {}),
        ...(assigneeUpdate ? { assignedUsers: assigneeUpdate } : {}),
      },
      include: {
        customer: { select: { id: true, companyName: true } },
        assignedUsers: { select: { id: true, fullName: true, email: true } },
        tasks: { select: { id: true, status: true } },
      },
    });

    const activeCount = await tx.project.count({
      where: { organizationId: actor.organizationId, status: { not: 'ARCHIVED' } },
    });

    await tx.usageCounter.updateMany({
      where: { organizationId: actor.organizationId },
      data: { projectsUsed: activeCount },
    });

    await writeAuditLog(
      {
        organizationId: actor.organizationId,
        actorId: actor.id,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: 'PROJECT_UPDATED',
        targetType: 'PROJECT',
        targetId: updated.id,
        details: `Updated project "${updated.name}" (${updated.status})`,
      },
      tx
    );

    const totalTasks = updated.tasks.length;
    const completedTasks = updated.tasks.filter((t) => t.status === 'DONE').length;
    const { tasks: _tasks, ...rest } = updated;

    return {
      ...rest,
      taskStats: {
        total: totalTasks,
        completed: completedTasks,
        progressPercent: totalTasks === 0 ? 0 : Math.round((completedTasks / totalTasks) * 100),
      },
    };
  });
}

export async function deleteProject(actor: AuthenticatedUser, projectId: string) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.project.findFirst({
      where: { id: projectId, organizationId: actor.organizationId },
    });
    if (!existing) {
      throw AppError.notFound('Project not found in this workspace.');
    }

    await tx.project.delete({ where: { id: existing.id } });

    const activeCount = await tx.project.count({
      where: { organizationId: actor.organizationId, status: { not: 'ARCHIVED' } },
    });

    await tx.usageCounter.updateMany({
      where: { organizationId: actor.organizationId },
      data: { projectsUsed: activeCount },
    });

    await writeAuditLog(
      {
        organizationId: actor.organizationId,
        actorId: actor.id,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: 'PROJECT_DELETED',
        targetType: 'PROJECT',
        targetId: existing.id,
        details: `Deleted project "${existing.name}"`,
      },
      tx
    );

    return { id: existing.id };
  });
}

async function filterValidOrgMemberIds(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  organizationId: string,
  candidateIds: string[]
): Promise<string[]> {
  if (!candidateIds.length) return [];
  const memberships = await tx.membership.findMany({
    where: {
      organizationId,
      userId: { in: candidateIds },
    },
    select: { userId: true },
  });
  return memberships.map((m) => m.userId);
}
