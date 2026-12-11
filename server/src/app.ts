import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import { prisma } from './lib/prisma';
import authRoutes from './routes/authRoutes';
import orgRoutes from './routes/orgRoutes';
import workspaceRoutes from './routes/workspaceRoutes';
import billingRoutes from './routes/billingRoutes';
import webhookRoutes from './routes/webhookRoutes';

export function createApp() {
  const app = express();

  app.use(cors({ origin: true, credentials: true }));

  // Stripe Webhook must receive raw Buffer before express.json() parses the stream
  app.use('/api/webhooks', express.raw({ type: 'application/json' }), webhookRoutes);

  app.use(express.json());

  app.get('/api/health', async (_req: Request, res: Response) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.status(200).json({
        success: true,
        status: 'ok',
        service: 'flowsuite-api',
        timestamp: new Date().toISOString(),
      });
    } catch {
      res.status(503).json({
        success: false,
        status: 'degraded',
        service: 'flowsuite-api',
        timestamp: new Date().toISOString(),
      });
    }
  });

  app.get('/api/plans', async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const plans = await prisma.plan.findMany({
        orderBy: { priceInr: 'asc' },
      });
      res.status(200).json({ success: true, data: plans });
    } catch (err) {
      next(err);
    }
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/org', orgRoutes);
  app.use('/api/billing', billingRoutes);
  app.use('/api', workspaceRoutes);

  app.use((_req: Request, res: Response) => {
    res.status(404).json({
      success: false,
      error: { code: 'NOT_FOUND', message: 'Route not found', statusCode: 404 },
    });
  });

  app.use((err: Error & { statusCode?: number; code?: string }, _req: Request, res: Response, _next: NextFunction) => {
    const statusCode = err.statusCode || 500;
    const code = err.code || 'INTERNAL_SERVER_ERROR';
    const message = statusCode === 500 ? 'An unexpected server error occurred.' : err.message;
    res.status(statusCode).json({
      success: false,
      error: { code, message, statusCode },
    });
  });

  return app;
}

const app = createApp();
export default app;
