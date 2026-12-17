import { Redis } from 'ioredis';
import { ENV } from './env.js';

let redisClient: Redis | null = null;
let isRedisAvailable = false;

try {
  redisClient = new Redis({
    host: ENV.REDIS_HOST,
    port: ENV.REDIS_PORT,
    password: ENV.REDIS_PASSWORD || undefined,
    lazyConnect: true,
    maxRetriesPerRequest: 1,
    retryStrategy: (times) => {
      if (times > 3) {
        return null; // Stop retrying if not available
      }
      return Math.min(times * 100, 1000);
    },
  });

  redisClient.on('connect', () => {
    isRedisAvailable = true;
    console.log('[Redis] Connected successfully');
  });

  redisClient.on('error', (err) => {
    isRedisAvailable = false;
    // Log as debug so development is not blocked if redis isn't running locally
    if (ENV.NODE_ENV === 'production') {
      console.warn('[Redis] Connection warning:', err.message);
    }
  });

  // Attempt connection asynchronously
  redisClient.connect().catch(() => {
    isRedisAvailable = false;
  });
} catch (err) {
  isRedisAvailable = false;
}

export const getRedis = (): Redis | null => redisClient;
export const getIsRedisAvailable = (): boolean => isRedisAvailable;

export const cacheGet = async <T>(key: string): Promise<T | null> => {
  if (!redisClient || !isRedisAvailable) return null;
  try {
    const data = await redisClient.get(key);
    return data ? JSON.parse(data) : null;
  } catch {
    return null;
  }
};

export const cacheSet = async (key: string, value: unknown, ttlSeconds = 300): Promise<void> => {
  if (!redisClient || !isRedisAvailable) return;
  try {
    await redisClient.set(key, JSON.stringify(value), 'EX', ttlSeconds);
  } catch {
    // Ignore cache write errors
  }
};

export const cacheDel = async (key: string): Promise<void> => {
  if (!redisClient || !isRedisAvailable) return;
  try {
    await redisClient.del(key);
  } catch {
    // Ignore cache delete errors
  }
};

