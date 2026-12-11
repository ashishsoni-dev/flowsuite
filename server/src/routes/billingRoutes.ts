import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { authenticate, requireRole } from '../middleware/authMiddleware';
import {
  completeLocalCheckout,
  createCheckoutSession,
  getBillingSummary,
  toggleCancelSubscription,
} from '../services/billingService';

const router = Router();

router.use(authenticate);

// GET /api/billing — View active subscription, usage quotas, and available plans (OWNER & ADMIN)
router.get(
  '/',
  requireRole('OWNER', 'ADMIN'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await getBillingSummary(req.authUser!.organizationId);
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

const checkoutSchema = z.object({
  planCode: z.enum(['FREE', 'STARTER', 'PRO']),
  billingCycle: z.enum(['MONTHLY', 'YEARLY']).default('MONTHLY'),
});

// POST /api/billing/checkout — Initiate upgrade/downgrade (OWNER only)
router.post(
  '/checkout',
  requireRole('OWNER'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = checkoutSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: parsed.error.issues[0]?.message || 'Invalid checkout request.',
            statusCode: 400,
          },
        });
      }

      const result = await createCheckoutSession({
        organizationId: req.authUser!.organizationId,
        actorId: req.authUser!.id,
        actorEmail: req.authUser!.email,
        actorRole: req.authUser!.role,
        planCode: parsed.data.planCode,
        billingCycle: parsed.data.billingCycle,
      });

      res.status(200).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

const completeSimSchema = z.object({
  planCode: z.enum(['STARTER', 'PRO']),
  billingCycle: z.enum(['MONTHLY', 'YEARLY']).default('MONTHLY'),
  sessionId: z.string().optional(),
});

// POST /api/billing/checkout/complete-test — Complete local test checkout session (OWNER only)
router.post(
  '/checkout/complete-test',
  requireRole('OWNER'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = completeSimSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: parsed.error.issues[0]?.message || 'Invalid test session parameters.',
            statusCode: 400,
          },
        });
      }

      const subscription = await completeLocalCheckout({
        organizationId: req.authUser!.organizationId,
        actorId: req.authUser!.id,
        actorEmail: req.authUser!.email,
        actorRole: req.authUser!.role,
        planCode: parsed.data.planCode,
        billingCycle: parsed.data.billingCycle,
        sessionId: parsed.data.sessionId,
      });

      res.status(200).json({ success: true, data: subscription });
    } catch (err) {
      next(err);
    }
  }
);

const cancelSchema = z.object({
  cancelAtPeriodEnd: z.boolean(),
});

// POST /api/billing/cancel — Toggle cancel-at-period-end (OWNER only)
router.post(
  '/cancel',
  requireRole('OWNER'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = cancelSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'cancelAtPeriodEnd boolean is required.',
            statusCode: 400,
          },
        });
      }

      const subscription = await toggleCancelSubscription({
        organizationId: req.authUser!.organizationId,
        actorId: req.authUser!.id,
        actorEmail: req.authUser!.email,
        actorRole: req.authUser!.role,
        cancelAtPeriodEnd: parsed.data.cancelAtPeriodEnd,
      });

      res.status(200).json({ success: true, data: subscription });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
