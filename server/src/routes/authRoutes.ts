import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import {
  registerWorkspace,
  loginUser,
  refreshSession,
  requestPasswordReset,
  confirmPasswordReset,
} from '../services/authService';
import { authenticate } from '../middleware/authMiddleware';
import { prisma } from '../lib/prisma';

const router = Router();

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  email: z.string().trim().email('Valid work email is required'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  organizationName: z.string().trim().min(2, 'Organization name must be at least 2 characters').max(140),
});

const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(1, 'Password is required'),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token is required'),
});

const forgotSchema = z.object({
  email: z.string().trim().email('Valid email is required'),
});

const resetSchema = z.object({
  token: z.string().min(1, 'Reset token is required'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters').max(128),
});

router.post('/register', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message || 'Invalid registration payload.',
          statusCode: 400,
        },
      });
      return;
    }

    const session = await registerWorkspace(parsed.data);
    res.status(201).json({ success: true, data: session });
  } catch (err) {
    next(err);
  }
});

router.post('/login', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message || 'Invalid login payload.',
          statusCode: 400,
        },
      });
      return;
    }

    const session = await loginUser(parsed.data);
    res.status(200).json({ success: true, data: session });
  } catch (err) {
    next(err);
  }
});

router.post('/refresh', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = refreshSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message || 'Refresh token is required.',
          statusCode: 400,
        },
      });
      return;
    }

    const session = await refreshSession(parsed.data.refreshToken);
    res.status(200).json({ success: true, data: session });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', (_req: Request, res: Response) => {
  res.status(200).json({ success: true, data: { loggedOut: true } });
});

router.post('/forgot-password', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = forgotSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message || 'Valid email is required.',
          statusCode: 400,
        },
      });
      return;
    }

    const result = await requestPasswordReset(parsed.data.email);
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

router.post('/reset-password', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = resetSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message || 'Invalid reset request.',
          statusCode: 400,
        },
      });
      return;
    }

    const result = await confirmPasswordReset(parsed.data.token, parsed.data.newPassword);
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

router.get('/me', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authUser = req.authUser!;
    const org = await prisma.organization.findUnique({
      where: { id: authUser.organizationId },
      select: { id: true, name: true },
    });
    const sub = await prisma.subscription.findUnique({
      where: { organizationId: authUser.organizationId },
      include: { plan: { select: { code: true } } },
    });

    res.status(200).json({
      success: true,
      data: {
        id: authUser.id,
        fullName: authUser.fullName,
        email: authUser.email,
        role: authUser.role,
        organizationId: authUser.organizationId,
        organizationName: org?.name || 'Workspace',
        planCode: sub?.plan.code || 'FREE',
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
