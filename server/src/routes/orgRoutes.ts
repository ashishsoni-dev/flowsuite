import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { authenticate, requireRole } from '../middleware/authMiddleware';
import {
  getOrganizationOverview,
  listTeamMembersAndInvites,
  createTeamInvite,
  previewInviteByToken,
  acceptInviteAndJoin,
  updateMemberRole,
  removeTeamMember,
  revokeInvite,
  deleteOrganizationWorkspace,
} from '../services/orgService';
import { listAuditLogs, exportAuditLogsCsv } from '../services/auditService';

const router = Router();

const inviteSchema = z.object({
  email: z.string().trim().email('Valid email address is required'),
  role: z.enum(['ADMIN', 'MANAGER', 'MEMBER']).default('MEMBER'),
});

const acceptInviteSchema = z.object({
  token: z.string().min(1, 'Invite token is required'),
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

const updateRoleSchema = z.object({
  role: z.enum(['ADMIN', 'MANAGER', 'MEMBER']),
});

// Public invite preview & acceptance (Screen 04: /accept-invite)
router.get('/invites/:token', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const preview = await previewInviteByToken(String(req.params.token));
    res.status(200).json({ success: true, data: preview });
  } catch (err) {
    next(err);
  }
});

router.post('/invites/accept', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = acceptInviteSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message || 'Invalid invite acceptance payload.',
          statusCode: 400,
        },
      });
      return;
    }

    const session = await acceptInviteAndJoin(parsed.data);
    res.status(201).json({ success: true, data: session });
  } catch (err) {
    next(err);
  }
});

// Authenticated organization routes
router.get('/', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const overview = await getOrganizationOverview(req.authUser!.organizationId);
    res.status(200).json({ success: true, data: overview });
  } catch (err) {
    next(err);
  }
});

router.get('/members', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const directory = await listTeamMembersAndInvites(req.authUser!.organizationId);
    res.status(200).json({ success: true, data: directory });
  } catch (err) {
    next(err);
  }
});

// Immutable Audit Logs (Screen 11: OWNER & ADMIN)
router.get('/audit-logs', authenticate, requireRole('OWNER', 'ADMIN'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 20);
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const action = typeof req.query.action === 'string' ? req.query.action : undefined;

    const result = await listAuditLogs({
      organizationId: req.authUser!.organizationId,
      page,
      limit,
      search,
      action,
    });

    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

router.get('/audit-logs/export', authenticate, requireRole('OWNER', 'ADMIN'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const csv = await exportAuditLogsCsv(req.authUser!.organizationId);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="flowsuite-audit-logs.csv"');
    res.status(200).send(csv);
  } catch (err) {
    next(err);
  }
});

router.post('/invites', authenticate, requireRole('OWNER', 'ADMIN'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = inviteSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message || 'Invalid invite request.',
          statusCode: 400,
        },
      });
      return;
    }

    const authUser = req.authUser!;
    const invite = await createTeamInvite({
      organizationId: authUser.organizationId,
      actorId: authUser.id,
      actorEmail: authUser.email,
      actorRole: authUser.role,
      email: parsed.data.email,
      role: parsed.data.role,
    });

    res.status(201).json({ success: true, data: invite });
  } catch (err) {
    next(err);
  }
});

router.delete('/invites/:inviteId', authenticate, requireRole('OWNER', 'ADMIN'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authUser = req.authUser!;
    const result = await revokeInvite({
      organizationId: authUser.organizationId,
      actorId: authUser.id,
      actorEmail: authUser.email,
      actorRole: authUser.role,
      inviteId: String(req.params.inviteId),
    });
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

router.patch('/members/:memberId/role', authenticate, requireRole('OWNER'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = updateRoleSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message || 'Invalid role selection.',
          statusCode: 400,
        },
      });
      return;
    }

    const authUser = req.authUser!;
    const result = await updateMemberRole({
      organizationId: authUser.organizationId,
      actorId: authUser.id,
      actorEmail: authUser.email,
      actorRole: authUser.role,
      memberId: String(req.params.memberId),
      newRole: parsed.data.role,
    });

    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

router.delete('/members/:memberId', authenticate, requireRole('OWNER'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authUser = req.authUser!;
    const result = await removeTeamMember({
      organizationId: authUser.organizationId,
      actorId: authUser.id,
      actorEmail: authUser.email,
      actorRole: authUser.role,
      memberId: String(req.params.memberId),
    });

    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

router.delete('/', authenticate, requireRole('OWNER'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authUser = req.authUser!;
    const result = await deleteOrganizationWorkspace({
      organizationId: authUser.organizationId,
      actorId: authUser.id,
    });
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

export default router;
