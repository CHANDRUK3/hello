const rateLimit = require("express-rate-limit");
const { RedisStore } = require("rate-limit-redis");
const redis = require("../config/redis");

/**
 * Auth Rate Limiter
 * Protects: POST /api/auth/login, POST /api/auth/register
 * Limit:    10 attempts per minute per IP
 */
const authLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 10,
  message: {
    success: false,
    message:
      "Too many attempts. Please wait 1 minute before trying again.",
  },
  standardHeaders: true, // Return rate limit info in RateLimit-* headers
  legacyHeaders: false,
  store: new RedisStore({
    sendCommand: (...args) => redis.call(...args),
    prefix: "rl:auth:",
  }),
  keyGenerator: (req) => {
    // Rate-limit by IP address
    return req.ip || req.headers["x-forwarded-for"] || "unknown";
  },
  handler: (req, res) => {
    console.warn(
      `🚫 Rate limit exceeded on auth route: IP=${req.ip}, Route=${req.path}`
    );
    res.status(429).json({
      success: false,
      message: "Too many attempts. Please wait 1 minute before trying again.",
      retryAfter: Math.ceil(req.rateLimit.resetTime / 1000),
    });
  },
});

/**
 * General API Rate Limiter
 * Protects: /api/service/*, /api/customer/profile
 * Limit:    100 requests per 15 minutes per IP
 */
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100,
  message: {
    success: false,
    message: "Too many requests. Please try again later.",
  },
  standardHeaders: true,
  legacyHeaders: false,
  store: new RedisStore({
    sendCommand: (...args) => redis.call(...args),
    prefix: "rl:general:",
  }),
  keyGenerator: (req) => {
    return req.ip || req.headers["x-forwarded-for"] || "unknown";
  },
  handler: (req, res) => {
    console.warn(
      `🚫 Rate limit exceeded on general route: IP=${req.ip}, Route=${req.path}`
    );
    res.status(429).json({
      success: false,
      message: "Too many requests. Please try again later.",
    });
  },
});

module.exports = { authLimiter, generalLimiter };
