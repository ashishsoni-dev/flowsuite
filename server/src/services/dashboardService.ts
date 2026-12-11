import { prisma } from '../lib/prisma';
import { AuthenticatedUser } from '../middleware/authMiddleware';

export async function getDashboardOverview(actor: AuthenticatedUser) {
  const isMember = actor.role === 'MEMBER';

  const [
    subscription,
    usageCounter,
    activeMembersCount,
    pendingInvitesCount,
    activeProjectsCount,
    openTasksCount,
    completedTasksCount,
    activeCustomersCount,
    recentProjects,
    recentActivity,
  ] = await Promise.all([
    prisma.subscription.findUnique({
      where: { organizationId: actor.organizationId },
      include: { plan: true },
    }),
    prisma.usageCounter.findUnique({
      where: { organizationId: actor.organizationId },
    }),
    prisma.membership.count({
      where: { organizationId: actor.organizationId },
    }),
    prisma.invite.count({
      where: { organizationId: actor.organizationId, status: 'PENDING' },
    }),
    prisma.project.count({
      where: {
        organizationId: actor.organizationId,
        status: { not: 'ARCHIVED' },
        ...(isMember ? { assignedUsers: { some: { id: actor.id } } } : {}),
      },
    }),
    prisma.task.count({
      where: {
        organizationId: actor.organizationId,
        status: { in: ['TODO', 'IN_PROGRESS'] },
        ...(isMember
          ? {
              OR: [
                { assigneeId: actor.id },
                { project: { assignedUsers: { some: { id: actor.id } } } },
              ],
            }
          : {}),
      },
    }),
    prisma.task.count({
      where: {
        organizationId: actor.organizationId,
        status: 'DONE',
        ...(isMember
          ? {
              OR: [
                { assigneeId: actor.id },
                { project: { assignedUsers: { some: { id: actor.id } } } },
              ],
            }
          : {}),
      },
    }),
    isMember
      ? Promise.resolve(0)
      : prisma.customer.count({
          where: { organizationId: actor.organizationId, status: 'ACTIVE' },
        }),
    prisma.project.findMany({
      where: {
        organizationId: actor.organizationId,
        ...(isMember ? { assignedUsers: { some: { id: actor.id } } } : {}),
      },
      include: {
        customer: { select: { companyName: true } },
        tasks: { select: { status: true } },
      },
      orderBy: { updatedAt: 'desc' },
      take: 4,
    }),
    prisma.auditLog.findMany({
      where: { organizationId: actor.organizationId },
      orderBy: { createdAt: 'desc' },
      take: 6,
    }),
  ]);

  const plan = subscription?.plan;

  return {
    kpis: {
      activeProjects: activeProjectsCount,
      openTasks: openTasksCount,
      completedTasks: completedTasksCount,
      activeCustomers: activeCustomersCount,
      teamMembers: activeMembersCount,
    },
    usageMeters: {
      planCode: plan?.code || 'FREE',
      planName: plan?.name || 'Free',
      seats: {
        used: activeMembersCount,
        pending: pendingInvitesCount,
        limit: plan?.maxSeats ?? 3,
      },
      projects: {
        used: activeProjectsCount,
        limit: plan?.maxProjects ?? null,
      },
      apiRequests: {
        used: usageCounter?.apiRequestsUsed ?? 0,
        limit: plan?.maxApiRequestsPerMonth ?? 1000,
      },
    },
    recentProjects: recentProjects.map((p) => {
      const total = p.tasks.length;
      const done = p.tasks.filter((t) => t.status === 'DONE').length;
      return {
        id: p.id,
        name: p.name,
        status: p.status,
        customerName: p.customer?.companyName || null,
        progressPercent: total === 0 ? 0 : Math.round((done / total) * 100),
        totalTasks: total,
        completedTasks: done,
      };
    }),
    recentActivity,
  };
}
