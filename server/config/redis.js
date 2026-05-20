const Redis = require("ioredis");

// Create Redis client using REDIS_URL from .env or fallback to localhost
const redis = new Redis(process.env.REDIS_URL || "redis://localhost:6379", {
  lazyConnect: false,
  retryStrategy(times) {
    // Retry with exponential backoff, max 30s
    const delay = Math.min(times * 50, 30000);
    return delay;
  },
  maxRetriesPerRequest: 3,
});

redis.on("connect", () => {
  console.log("✅ Redis connected successfully");
});

redis.on("error", (err) => {
  console.error("❌ Redis connection error:", err.message);
});

redis.on("ready", () => {
  console.log("🚀 Redis client is ready");
});

redis.on("reconnecting", () => {
  console.log("🔄 Redis reconnecting...");
});

module.exports = redis;
