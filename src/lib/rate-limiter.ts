/**
 * In-memory sliding window rate limiter.
 *
 * Uses a token bucket variant: each key gets a bucket that refills over time.
 * For production at scale, swap this with a Redis-backed limiter —
 * the interface stays the same.
 */

interface Bucket {
  tokens: number;
  lastRefill: number;
}

interface RateLimiterConfig {
  maxTokens: number;
  refillRate: number; // tokens per second
  windowMs: number;
}

const DEFAULT_CONFIG: RateLimiterConfig = {
  maxTokens: 60,
  refillRate: 1, // 1 token/sec = 60/min
  windowMs: 60_000,
};

class RateLimiter {
  private buckets = new Map<string, Bucket>();
  private config: RateLimiterConfig;
  private cleanupInterval: ReturnType<typeof setInterval>;

  constructor(config: Partial<RateLimiterConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };

    this.cleanupInterval = setInterval(() => this.cleanup(), 60_000);
    if (typeof this.cleanupInterval === "object" && "unref" in this.cleanupInterval) {
      this.cleanupInterval.unref();
    }
  }

  consume(key: string): { allowed: boolean; remaining: number; resetMs: number } {
    const now = Date.now();
    let bucket = this.buckets.get(key);

    if (!bucket) {
      bucket = { tokens: this.config.maxTokens, lastRefill: now };
      this.buckets.set(key, bucket);
    }

    const elapsed = (now - bucket.lastRefill) / 1000;
    bucket.tokens = Math.min(
      this.config.maxTokens,
      bucket.tokens + elapsed * this.config.refillRate
    );
    bucket.lastRefill = now;

    if (bucket.tokens >= 1) {
      bucket.tokens -= 1;
      return {
        allowed: true,
        remaining: Math.floor(bucket.tokens),
        resetMs: Math.ceil((1 / this.config.refillRate) * 1000),
      };
    }

    const waitTime = Math.ceil(((1 - bucket.tokens) / this.config.refillRate) * 1000);
    return {
      allowed: false,
      remaining: 0,
      resetMs: waitTime,
    };
  }

  private cleanup() {
    const now = Date.now();
    for (const [key, bucket] of this.buckets) {
      if (now - bucket.lastRefill > this.config.windowMs * 2) {
        this.buckets.delete(key);
      }
    }
  }
}

export const apiLimiter = new RateLimiter({ maxTokens: 60, refillRate: 1 });
export const redirectLimiter = new RateLimiter({ maxTokens: 200, refillRate: 5 });
