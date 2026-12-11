import { Router, Request, Response, NextFunction } from 'express';
import { handleBillingWebhookEvent } from '../services/billingService';

const router = Router();

// POST /api/webhooks/stripe — Accepts raw JSON event buffer for local & automated webhook testing
router.post('/stripe', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const rawBody = Buffer.isBuffer(req.body)
      ? req.body
      : Buffer.from(JSON.stringify(req.body || {}), 'utf8');

    const result = await handleBillingWebhookEvent(rawBody);
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

export default router;
