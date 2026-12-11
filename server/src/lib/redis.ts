import Redis from 'ioredis';
import { env } from '../config/env';

declare global {
  // eslint-disable-next-line no-var
  var __flowsuiteRedis: Redis | undefined;
}

function createRedisClient(): Redis {
  const client = new Redis(env.REDIS_URL, {
    maxRetriesPerRequest: 3,
    enableReadyCheck: true,
    lazyConnect: false,
  });

  client.on('error', (err) => {
    console.error('[Redis] Connection error:', err.message);
  });

  return client;
}

export const redis = global.__flowsuiteRedis ?? createRedisClient();

if (env.NODE_ENV !== 'production') {
  global.__flowsuiteRedis = redis;
}

export async function checkRedisHealth(): Promise<{ status: 'connected' | 'disconnected'; latencyMs: number }> {
  const start = Date.now();
  try {
    const pong = await redis.ping();
    return {
      status: pong === 'PONG' ? 'connected' : 'disconnected',
      latencyMs: Date.now() - start,
    };
  } catch {
    return {
      status: 'disconnected',
      latencyMs: Date.now() - start,
    };
  }
}
