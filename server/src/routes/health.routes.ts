import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { checkRedisHealth } from '../lib/redis';
import { env } from '../config/env';

const router = Router();

/**
 * GET /api/health
 * Public system health probe verifying PostgreSQL, Redis, and seeded Plan catalog.
 */
router.get('/health', async (_req: Request, res: Response) => {
  const dbStart = Date.now();
  let dbStatus: 'connected' | 'disconnected' = 'disconnected';
  let plans: Array<{
    code: string;
    name: string;
    priceInr: number;
    maxSeats: number;
    maxProjects: number | null;
    maxApiRequestsPerMonth: number;
    entitlements: string[];
  }> = [];

  try {
    plans = await prisma.plan.findMany({
      where: { isActive: true },
      orderBy: { priceInr: 'asc' },
      select: {
        code: true,
        name: true,
        priceInr: true,
        maxSeats: true,
        maxProjects: true,
        maxApiRequestsPerMonth: true,
        entitlements: true,
      },
    });
    dbStatus = 'connected';
  } catch {
    dbStatus = 'disconnected';
  }
  const dbLatencyMs = Date.now() - dbStart;

  const redisHealth = await checkRedisHealth();
  const isHealthy = dbStatus === 'connected' && redisHealth.status === 'connected';

  return res.status(isHealthy ? 200 : 503).json({
    success: isHealthy,
    service: 'flowsuite-api',
    version: '1.0.0',
    environment: env.NODE_ENV,
    timestamp: new Date().toISOString(),
    dependencies: {
      database: dbStatus,
      databaseLatencyMs: dbLatencyMs,
      redis: redisHealth.status,
      redisLatencyMs: redisHealth.latencyMs,
    },
    catalog: {
      plansSeeded: plans.length,
      plans,
    },
  });
});

/**
 * GET /api/plans
 * Public database-driven subscription plan catalog (PRD Section 7).
 */
router.get('/plans', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const plans = await prisma.plan.findMany({
      where: { isActive: true },
      orderBy: { priceInr: 'asc' },
      select: {
        id: true,
        code: true,
        name: true,
        priceInr: true,
        maxSeats: true,
        maxProjects: true,
        maxApiRequestsPerMonth: true,
        entitlements: true,
      },
    });

    return res.status(200).json({
      success: true,
      data: plans,
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
