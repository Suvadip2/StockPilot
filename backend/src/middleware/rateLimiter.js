const { AppError } = require('../utils/AppError');

/**
 * Lightweight sliding-window in-memory rate limiter.
 */
function createRateLimiter({ windowMs = 60_000, max = 120, message = 'Too many requests, please try again later.' } = {}) {
  const hits = new Map();

  return (req, res, next) => {
    if (process.env.NODE_ENV === 'test') {
      return next();
    }

    const now = Date.now();
    const key = `${req.ip || 'unknown'}:${req.baseUrl || ''}`;
    const entry = hits.get(key) || { count: 0, resetAt: now + windowMs };

    if (now > entry.resetAt) {
      entry.count = 0;
      entry.resetAt = now + windowMs;
    }

    entry.count += 1;
    hits.set(key, entry);

    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, max - entry.count)));

    if (entry.count > max) {
      return next(new AppError(message, 429, 'RATE_LIMITED'));
    }

    if (hits.size > 5000) {
      for (const [k, v] of hits.entries()) {
        if (now > v.resetAt) hits.delete(k);
      }
    }

    return next();
  };
}

module.exports = { createRateLimiter };

