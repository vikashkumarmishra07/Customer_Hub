import Redis from 'ioredis';
import { env } from './env';

let redisClient: Redis | null = null;
let redisAvailable = false;

export function initRedis(): Redis | null {
  if (!env.REDIS_URL) {
    return null;
  }

  try {
    redisClient = new Redis(env.REDIS_URL, {
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      lazyConnect: true,
      retryStrategy: (times) => {
        if (times > 2) return null;
        return 500;
      },
    });

    redisClient.on('ready', () => {
      redisAvailable = true;
    });

    redisClient.on('error', () => {
      redisAvailable = false;
    });

    redisClient.connect().catch(() => {
      redisAvailable = false;
    });

    return redisClient;
  } catch {
    return null;
  }
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  if (!redisClient || !redisAvailable) return null;
  try {
    const raw = await redisClient.get(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export async function cacheSet(key: string, value: unknown, ttlSeconds = 120): Promise<void> {
  if (!redisClient || !redisAvailable) return;
  try {
    await redisClient.set(key, JSON.stringify(value), 'EX', ttlSeconds);
  } catch {
    // Cache failures are non-fatal
  }
}

export async function cacheDelPattern(pattern: string): Promise<void> {
  if (!redisClient || !redisAvailable) return;
  try {
    const keys = await redisClient.keys(pattern);
    if (keys.length > 0) {
      await redisClient.del(...keys);
    }
  } catch {
    // Cache failures are non-fatal
  }
}
