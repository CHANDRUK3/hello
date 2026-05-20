const jwt = require("jsonwebtoken");
const redis = require("../config/redis");

/**
 * Auth Middleware with Redis Blacklist Check
 *
 * Flow:
 * 1. Read JWT from cookie
 * 2. Verify JWT signature
 * 3. Check Redis blacklist (tokens blacklisted on logout)
 * 4. Attach user to req and call next()
 */
const authMiddleware = async (req, res, next) => {
  const token = req.cookies.token;

  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  try {
    // Step 1: Verify JWT signature
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Step 2: Check if token is blacklisted in Redis
    const isBlacklisted = await redis.get(`blacklist:${token}`);
    if (isBlacklisted) {
      return res.status(401).json({
        success: false,
        message: "Token has been invalidated. Please log in again.",
      });
    }

    // Step 3: Attach user payload to request
    req.user = decoded;
    next();
  } catch (error) {
    if (error.name === "TokenExpiredError") {
      return res.status(401).json({
        success: false,
        message: "Token expired. Please log in again.",
      });
    }
    return res.status(401).json({
      success: false,
      message: "Invalid token",
    });
  }
};

module.exports = authMiddleware;
