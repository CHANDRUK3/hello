const redis = require("../config/redis");

/**
 * Redis Cache Middleware Factory
 *
 * Usage:
 *   router.get("/", cacheMiddleware("packages", 300), getAllPackages);
 *
 * @param {string} keyPrefix  - Cache key prefix (e.g. "packages", "hotels")
 * @param {number} ttlSeconds - Cache TTL in seconds (default: 300 = 5 min)
 */
const cacheMiddleware = (keyPrefix, ttlSeconds = 300) => {
  return async (req, res, next) => {
    // Build a unique cache key from prefix + URL (includes query params)
    const cacheKey = `cache:${keyPrefix}:${req.url}`;

    try {
      const cached = await redis.get(cacheKey);

      if (cached) {
        console.log(`🎯 Cache HIT: ${cacheKey}`);
        return res.status(200).json(JSON.parse(cached));
      }

      // Cache MISS – intercept res.json to cache the response before sending
      console.log(`📦 Cache MISS: ${cacheKey}`);
      const originalJson = res.json.bind(res);

      res.json = async (data) => {
        // Only cache successful responses
        if (res.statusCode >= 200 && res.statusCode < 300) {
          try {
            await redis.set(cacheKey, JSON.stringify(data), "EX", ttlSeconds);
            console.log(`💾 Cached: ${cacheKey} (TTL: ${ttlSeconds}s)`);
          } catch (cacheErr) {
            console.error("Cache write error:", cacheErr.message);
          }
        }
        return originalJson(data);
      };

      next();
    } catch (err) {
      // If Redis is down, silently fall through to MongoDB
      console.error("Cache middleware error:", err.message);
      next();
    }
  };
};

/**
 * Delete all cache keys that match a given prefix.
 * Call this after create/update/delete mutations.
 *
 * @param {string} keyPrefix - e.g. "packages", "hotels", "flights"
 */
const invalidateCache = async (keyPrefix) => {
  try {
    const pattern = `cache:${keyPrefix}:*`;
    let cursor = "0";
    const keysToDelete = [];

    // Use SCAN to safely find all matching keys (non-blocking)
    do {
      const [nextCursor, keys] = await redis.scan(
        cursor,
        "MATCH",
        pattern,
        "COUNT",
        100
      );
      cursor = nextCursor;
      keysToDelete.push(...keys);
    } while (cursor !== "0");

    if (keysToDelete.length > 0) {
      await redis.del(...keysToDelete);
      console.log(
        `🗑️  Cache invalidated: ${keysToDelete.length} key(s) for prefix "${keyPrefix}"`
      );
    }
  } catch (err) {
    console.error("Cache invalidation error:", err.message);
  }
};

module.exports = { cacheMiddleware, invalidateCache };
