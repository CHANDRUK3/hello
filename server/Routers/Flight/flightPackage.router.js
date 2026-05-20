const express = require("express");
const router = express.Router();
const { cacheMiddleware, invalidateCache } = require("../../middlewares/cache.middleware");
const {
  createFlightPackage,
  getAllFlightPackages,
  getFlightPackagesBySearch,
  getFlightPackageById,
  updateFlightPackage,
  deleteFlightPackage,
} = require("../../Controllers/Flight/flightPackage.controller");

// ── GET routes: served from Redis cache (5 min TTL) ──────────────────────────
router.get("/search", cacheMiddleware("flights", 300), getFlightPackagesBySearch);
router.get("/", cacheMiddleware("flights", 300), getAllFlightPackages);
router.get("/:id", cacheMiddleware("flights", 300), getFlightPackageById);

// ── Mutation routes: bust cache after write ───────────────────────────────────
router.post("/", async (req, res, next) => { await invalidateCache("flights"); next(); }, createFlightPackage);
router.put("/:id", async (req, res, next) => { await invalidateCache("flights"); next(); }, updateFlightPackage);
router.delete("/:id", async (req, res, next) => { await invalidateCache("flights"); next(); }, deleteFlightPackage);

module.exports = router;
