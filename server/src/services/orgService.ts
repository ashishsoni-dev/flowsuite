import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { prisma } from '../lib/prisma';
import { signAccessToken, signRefreshToken, WorkspaceRole } from '../lib/jwt';
import { writeAuditLog } from './auditService';

function createHttpError(statusCode: number, code: string, message: string) {
  const err = new Error(message) as Error & { statusCode?: number; code?: string };
  err.statusCode = statusCode;
  err.code = code;
  return err;
}

export async function getOrganizationOverview(organizationId: string) {
  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    include: {
      subscription: { include: { plan: true } },
    },
  });

  if (!org) {
    throw createHttpError(404, 'ORG_NOT_FOUND', 'Organization not found.');
  }

  const [memberCount, pendingInviteCount, projectCount] = await Promise.all([
    prisma.membership.count({ where: { organizationId } }),
    prisma.invite.count({ where: { organizationId, status: 'PENDING', expiresAt: { gt: new Date() } } }),
    prisma.project.count({ where: { organizationId } }),
  ]);

  const plan = org.subscription?.plan;
  return {
    id: org.id,
    name: org.name,
    slug: org.slug,
    createdAt: org.createdAt,
    plan: plan
      ? {
          code: plan.code,
          name: plan.name,
          priceInr: plan.priceInr,
          maxSeats: plan.maxSeats,
          maxProjects: plan.maxProjects,
          maxApiRequestsPerMonth: plan.maxApiRequestsPerMonth,
          entitlements: plan.entitlements,
        }
      : null,
    subscriptionStatus: org.subscription?.status || 'ACTIVE',
    usage: {
      seatsUsed: memberCount,
      pendingInvites: pendingInviteCount,
      maxSeats: plan?.maxSeats ?? 3,
      projectsUsed: projectCount,
      maxProjects: plan?.maxProjects ?? 2,
    },
  };
}

export async function listTeamMembersAndInvites(organizationId: string) {
  const memberships = await prisma.membership.findMany({
    where: { organizationId },
    include: {
      user: {
        select: { id: true, fullName: true, email: true, avatarUrl: true },
      },
    },
    orderBy: { joinedAt: 'asc' },
  });

  const invites = await prisma.invite.findMany({
    where: { organizationId, status: 'PENDING', expiresAt: { gt: new Date() } },
    orderBy: { createdAt: 'desc' },
  });

  return {
    members: memberships.map((m) => ({
      id: m.id,
      userId: m.userId,
      fullName: m.user.fullName,
      email: m.user.email,
      avatarUrl: m.user.avatarUrl,
      role: m.role,
      joinedAt: m.joinedAt,
    })),
    pendingInvites: invites.map((inv) => ({
      id: inv.id,
      email: inv.email,
      role: inv.role,
      token: inv.token,
      inviteUrl: `/accept-invite?token=${inv.token}`,
      expiresAt: inv.expiresAt,
      createdAt: inv.createdAt,
    })),
  };
}

export async function createTeamInvite(input: {
  organizationId: string;
  actorId: string;
  actorEmail: string;
  actorRole: WorkspaceRole;
  email: string;
  role: 'ADMIN' | 'MANAGER' | 'MEMBER';
}) {
  const normalizedEmail = input.email.trim().toLowerCase();

  // Admins cannot invite another Admin if policy restricts, or allow Owner/Admin to invite Admin/Manager/Member per PRD FR-10
  const org = await prisma.organization.findUnique({
    where: { id: input.organizationId },
    include: { subscription: { include: { plan: true } } },
  });
  if (!org) {
    throw createHttpError(404, 'ORG_NOT_FOUND', 'Organization not found.');
  }

  const maxSeats = org.subscription?.plan.maxSeats ?? 3;
  const [activeMembers, activeInvites] = await Promise.all([
    prisma.membership.count({ where: { organizationId: input.organizationId } }),
    prisma.invite.count({
      where: {
        organizationId: input.organizationId,
        status: 'PENDING',
        expiresAt: { gt: new Date() },
      },
    }),
  ]);

  if (activeMembers + activeInvites >= maxSeats) {
    throw createHttpError(
      403,
      'PLAN_SEAT_LIMIT_REACHED',
      `Your ${org.subscription?.plan.name || 'Free'} plan allows up to ${maxSeats} seats (${activeMembers} active, ${activeInvites} pending). Upgrade your plan to invite more members.`
    );
  }

  // Check if user already exists (FR-13: 1 org per user)
  const existingUser = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    include: { membership: true },
  });
  if (existingUser?.membership) {
    throw createHttpError(
      409,
      'USER_ALREADY_IN_ORG',
      'This email already belongs to an organization workspace.'
    );
  }

  const existingInvite = await prisma.invite.findFirst({
    where: {
      organizationId: input.organizationId,
      email: normalizedEmail,
      status: 'PENDING',
      expiresAt: { gt: new Date() },
    },
  });
  if (existingInvite) {
    throw createHttpError(409, 'INVITE_ALREADY_PENDING', 'An active invite already exists for this email.');
  }

  const token = crypto.randomBytes(24).toString('hex');
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  const invite = await prisma.$transaction(async (tx) => {
    const created = await tx.invite.create({
      data: {
        organizationId: input.organizationId,
        email: normalizedEmail,
        role: input.role,
        token,
        invitedById: input.actorId,
        expiresAt,
      },
    });

    await writeAuditLog(
      {
        organizationId: input.organizationId,
        actorId: input.actorId,
        actorEmail: input.actorEmail,
        actorRole: input.actorRole,
        action: 'MEMBER_INVITED',
        targetType: 'INVITE',
        targetId: created.id,
        details: `Invited ${normalizedEmail} as ${input.role}`,
        metadata: { email: normalizedEmail, role: input.role },
      },
      tx
    );

    return created;
  });

  return {
    id: invite.id,
    email: invite.email,
    role: invite.role,
    token: invite.token,
    inviteUrl: `/accept-invite?token=${invite.token}`,
    expiresAt: invite.expiresAt,
  };
}

export async function previewInviteByToken(token: string) {
  const invite = await prisma.invite.findUnique({
    where: { token },
    include: {
      organization: {
        include: { subscription: { include: { plan: true } } },
      },
    },
  });

  if (!invite || invite.status !== 'PENDING' || invite.expiresAt <= new Date()) {
    throw createHttpError(404, 'INVALID_OR_EXPIRED_INVITE', 'This invitation link is invalid or has expired.');
  }

  const inviter = await prisma.user.findUnique({
    where: { id: invite.invitedById },
    select: { fullName: true, email: true },
  });

  return {
    token: invite.token,
    email: invite.email,
    role: invite.role,
    organizationName: invite.organization.name,
    planName: invite.organization.subscription?.plan.name || 'Free',
    inviterName: inviter?.fullName || 'Workspace Admin',
    expiresAt: invite.expiresAt,
  };
}

export async function acceptInviteAndJoin(input: {
  token: string;
  fullName: string;
  password: string;
}) {
  const invite = await prisma.invite.findUnique({
    where: { token: input.token },
    include: {
      organization: {
        include: { subscription: { include: { plan: true } } },
      },
    },
  });

  if (!invite || invite.status !== 'PENDING' || invite.expiresAt <= new Date()) {
    throw createHttpError(400, 'INVALID_OR_EXPIRED_INVITE', 'This invitation link is invalid or has expired.');
  }

  const existingUser = await prisma.user.findUnique({
    where: { email: invite.email },
    include: { membership: true },
  });

  if (existingUser?.membership) {
    throw createHttpError(409, 'USER_ALREADY_IN_ORG', 'This account is already a member of a workspace.');
  }

  const passwordHash = await bcrypt.hash(input.password, 12);

  const result = await prisma.$transaction(async (tx) => {
    const user = existingUser
      ? await tx.user.update({
          where: { id: existingUser.id },
          data: { fullName: input.fullName.trim(), passwordHash },
        })
      : await tx.user.create({
          data: {
            email: invite.email,
            fullName: input.fullName.trim(),
            passwordHash,
          },
        });

    const membership = await tx.membership.create({
      data: {
        userId: user.id,
        organizationId: invite.organizationId,
        role: invite.role,
      },
    });

    await tx.invite.update({
      where: { id: invite.id },
      data: { status: 'ACCEPTED' },
    });

    await writeAuditLog(
      {
        organizationId: invite.organizationId,
        actorId: user.id,
        actorEmail: user.email,
        actorRole: invite.role,
        action: 'INVITE_ACCEPTED',
        targetType: 'MEMBERSHIP',
        targetId: membership.id,
        details: `${user.fullName} (${user.email}) accepted invite and joined as ${invite.role}`,
        metadata: { inviteId: invite.id, role: invite.role },
      },
      tx
    );

    return { user, membership };
  });

  const role = result.membership.role as WorkspaceRole;
  const accessToken = signAccessToken({
    sub: result.user.id,
    email: result.user.email,
    organizationId: invite.organizationId,
    role,
  });
  const refreshToken = signRefreshToken({
    sub: result.user.id,
    organizationId: invite.organizationId,
    tokenId: crypto.randomUUID(),
  });

  return {
    accessToken,
    refreshToken,
    user: {
      id: result.user.id,
      fullName: result.user.fullName,
      email: result.user.email,
      role,
      organizationId: invite.organizationId,
      organizationName: invite.organization.name,
      planCode: invite.organization.subscription?.plan.code || 'FREE',
    },
  };
}

export async function updateMemberRole(input: {
  organizationId: string;
  actorId: string;
  actorEmail: string;
  actorRole: WorkspaceRole;
  memberId: string;
  newRole: 'ADMIN' | 'MANAGER' | 'MEMBER';
}) {
  const target = await prisma.membership.findFirst({
    where: { id: input.memberId, organizationId: input.organizationId },
    include: { user: { select: { id: true, fullName: true, email: true } } },
  });

  if (!target) {
    throw createHttpError(404, 'MEMBER_NOT_FOUND', 'Team member not found in your organization.');
  }

  if (target.role === 'OWNER') {
    throw createHttpError(403, 'CANNOT_MODIFY_OWNER', 'The Organization Owner role cannot be changed.');
  }

  if (target.userId === input.actorId) {
    throw createHttpError(400, 'CANNOT_CHANGE_OWN_ROLE', 'You cannot change your own role.');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const m = await tx.membership.update({
      where: { id: target.id },
      data: { role: input.newRole },
    });

    await writeAuditLog(
      {
        organizationId: input.organizationId,
        actorId: input.actorId,
        actorEmail: input.actorEmail,
        actorRole: input.actorRole,
        action: 'ROLE_CHANGED',
        targetType: 'MEMBERSHIP',
        targetId: target.id,
        details: `Changed role of ${target.user.fullName} (${target.user.email}) from ${target.role} to ${input.newRole}`,
        metadata: { targetUserId: target.userId, oldRole: target.role, newRole: input.newRole },
      },
      tx
    );

    return m;
  });

  return {
    id: updated.id,
    userId: updated.userId,
    role: updated.role,
  };
}

export async function removeTeamMember(input: {
  organizationId: string;
  actorId: string;
  actorEmail: string;
  actorRole: WorkspaceRole;
  memberId: string;
}) {
  const target = await prisma.membership.findFirst({
    where: { id: input.memberId, organizationId: input.organizationId },
    include: { user: { select: { id: true, fullName: true, email: true } } },
  });

  if (!target) {
    throw createHttpError(404, 'MEMBER_NOT_FOUND', 'Team member not found in your organization.');
  }

  if (target.role === 'OWNER') {
    throw createHttpError(403, 'CANNOT_REMOVE_OWNER', 'The Organization Owner cannot be removed.');
  }

  await prisma.$transaction(async (tx) => {
    await tx.membership.delete({ where: { id: target.id } });

    await writeAuditLog(
      {
        organizationId: input.organizationId,
        actorId: input.actorId,
        actorEmail: input.actorEmail,
        actorRole: input.actorRole,
        action: 'MEMBER_REMOVED',
        targetType: 'MEMBERSHIP',
        targetId: target.id,
        details: `Removed ${target.user.fullName} (${target.user.email}) from workspace`,
        metadata: { removedUserId: target.userId, removedEmail: target.user.email, previousRole: target.role },
      },
      tx
    );
  });

  return { removed: true, id: target.id };
}

export async function revokeInvite(input: {
  organizationId: string;
  actorId: string;
  actorEmail: string;
  actorRole: WorkspaceRole;
  inviteId: string;
}) {
  const invite = await prisma.invite.findFirst({
    where: { id: input.inviteId, organizationId: input.organizationId, status: 'PENDING' },
  });

  if (!invite) {
    throw createHttpError(404, 'INVITE_NOT_FOUND', 'Pending invite not found.');
  }

  await prisma.$transaction(async (tx) => {
    await tx.invite.update({
      where: { id: invite.id },
      data: { status: 'REVOKED' },
    });

    await writeAuditLog(
      {
        organizationId: input.organizationId,
        actorId: input.actorId,
        actorEmail: input.actorEmail,
        actorRole: input.actorRole,
        action: 'INVITE_REVOKED',
        targetType: 'INVITE',
        targetId: invite.id,
        details: `Revoked pending invitation for ${invite.email}`,
        metadata: { email: invite.email, role: invite.role },
      },
      tx
    );
  });

  return { revoked: true, id: invite.id };
}

export async function deleteOrganizationWorkspace(input: {
  organizationId: string;
  actorId: string;
}) {
  const org = await prisma.organization.findUnique({ where: { id: input.organizationId } });
  if (!org) {
    throw createHttpError(404, 'ORG_NOT_FOUND', 'Organization not found.');
  }

  await prisma.organization.delete({ where: { id: input.organizationId } });
  return { deleted: true, organizationId: input.organizationId };
}
