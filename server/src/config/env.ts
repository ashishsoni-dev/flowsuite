import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(24000),
  CLIENT_URL: z.string().default('http://localhost:25173'),
  DATABASE_URL: z
    .string()
    .min(1)
    .default('postgresql://flowsuite:flowsuite_secret@localhost:25432/flowsuite_db?schema=public'),
  REDIS_URL: z.string().min(1).default('redis://localhost:26379'),
  JWT_ACCESS_SECRET: z
    .string()
    .min(16)
    .default('flowsuite-dev-access-secret-change-in-prod-2026'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(16)
    .default('flowsuite-dev-refresh-secret-change-in-prod-2026'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  STRIPE_SECRET_KEY: z.string().default('sk_test_placeholder'),
  STRIPE_WEBHOOK_SECRET: z.string().default('whsec_placeholder'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
