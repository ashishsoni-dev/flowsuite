import { TaskPriority, TaskStatus } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { AppError } from '../utils/AppError';
import { AuthenticatedUser } from '../middleware/authMiddleware';
import { writeAuditLog } from './auditService';

export interface TaskInput {
  projectId: string;
  title: string;
  description?: string | null;
  status?: TaskStatus;
  priority?: TaskPriority;
  dueDate?: string | null;
  assigneeId?: string | null;
}

export async function listTasks(
  actor: AuthenticatedUser,
  filters: { projectId?: string; status?: TaskStatus; priority?: TaskPriority }
) {
  const isMember = actor.role === 'MEMBER';

  return prisma.task.findMany({
    where: {
      organizationId: actor.organizationId,
      ...(filters.projectId ? { projectId: filters.projectId } : {}),
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.priority ? { priority: filters.priority } : {}),
      ...(isMember
        ? {
            OR: [
              { assigneeId: actor.id },
              { project: { assignedUsers: { some: { id: actor.id } } } },
            ],
          }
        : {}),
    },
    include: {
      project: { select: { id: true, name: true } },
      assignee: { select: { id: true, fullName: true, email: true } },
      createdBy: { select: { id: true, fullName: true } },
    },
    orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
  });
}

export async function createTask(actor: AuthenticatedUser, input: TaskInput) {
  const project = await prisma.project.findFirst({
    where: { id: input.projectId, organizationId: actor.organizationId },
    include: { assignedUsers: { select: { id: true } } },
  });

  if (!project) {
    throw AppError.notFound('Target project not found in this workspace.');
  }

  if (actor.role === 'MEMBER') {
    const isAssigned = project.assignedUsers.some((u) => u.id === actor.id);
    if (!isAssigned) {
      throw AppError.forbidden('Members can only create tasks inside projects assigned to them.');
    }
  }

  if (input.assigneeId) {
    const membership = await prisma.membership.findFirst({
      where: { userId: input.assigneeId, organizationId: actor.organizationId },
    });
    if (!membership) {
      throw AppError.badRequest('Assignee must belong to this organization.');
    }
  }

  const task = await prisma.task.create({
    data: {
      organizationId: actor.organizationId,
      projectId: project.id,
      title: input.title.trim(),
      description: input.description?.trim() || null,
      status: input.status || 'TODO',
      priority: input.priority || 'MEDIUM',
      dueDate: input.dueDate ? new Date(input.dueDate) : null,
      assigneeId:
        actor.role === 'MEMBER'
          ? input.assigneeId || actor.id
          : input.assigneeId || null,
      createdById: actor.id,
    },
    include: {
      project: { select: { id: true, name: true } },
      assignee: { select: { id: true, fullName: true, email: true } },
      createdBy: { select: { id: true, fullName: true } },
    },
  });

  await writeAuditLog({
    organizationId: actor.organizationId,
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'TASK_CREATED',
    targetType: 'TASK',
    targetId: task.id,
    details: `Created task "${task.title}" in project "${project.name}"`,
  });

  return task;
}

export async function updateTask(
  actor: AuthenticatedUser,
  taskId: string,
  input: Partial<Omit<TaskInput, 'projectId'>>
) {
  const existing = await prisma.task.findFirst({
    where: { id: taskId, organizationId: actor.organizationId },
    include: { project: { include: { assignedUsers: { select: { id: true } } } } },
  });

  if (!existing) {
    throw AppError.notFound('Task not found in this workspace.');
  }

  if (actor.role === 'MEMBER') {
    const canAccess =
      existing.assigneeId === actor.id ||
      existing.project.assignedUsers.some((u) => u.id === actor.id);
    if (!canAccess) {
      throw AppError.forbidden('You can only update tasks assigned to you or your projects.');
    }
  }

  if (input.assigneeId) {
    const membership = await prisma.membership.findFirst({
      where: { userId: input.assigneeId, organizationId: actor.organizationId },
    });
    if (!membership) {
      throw AppError.badRequest('Assignee must belong to this organization.');
    }
  }

  const updated = await prisma.task.update({
    where: { id: existing.id },
    data: {
      ...(input.title !== undefined ? { title: input.title.trim() } : {}),
      ...(input.description !== undefined
        ? { description: input.description?.trim() || null }
        : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.priority !== undefined ? { priority: input.priority } : {}),
      ...(input.dueDate !== undefined
        ? { dueDate: input.dueDate ? new Date(input.dueDate) : null }
        : {}),
      ...(input.assigneeId !== undefined ? { assigneeId: input.assigneeId || null } : {}),
    },
    include: {
      project: { select: { id: true, name: true } },
      assignee: { select: { id: true, fullName: true, email: true } },
      createdBy: { select: { id: true, fullName: true } },
    },
  });

  await writeAuditLog({
    organizationId: actor.organizationId,
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'TASK_UPDATED',
    targetType: 'TASK',
    targetId: updated.id,
    details: `Updated task "${updated.title}" (${updated.status})`,
  });

  return updated;
}

export async function deleteTask(actor: AuthenticatedUser, taskId: string) {
  const existing = await prisma.task.findFirst({
    where: { id: taskId, organizationId: actor.organizationId },
  });
  if (!existing) {
    throw AppError.notFound('Task not found in this workspace.');
  }

  await prisma.task.delete({ where: { id: existing.id } });

  await writeAuditLog({
    organizationId: actor.organizationId,
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'TASK_DELETED',
    targetType: 'TASK',
    targetId: existing.id,
    details: `Deleted task "${existing.title}"`,
  });

  return { id: existing.id };
}
