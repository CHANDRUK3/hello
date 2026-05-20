const express = require("express");
const router = express.Router();
const { cacheMiddleware, invalidateCache } = require("../../middlewares/cache.middleware");
const {
  createHotelPackage,
  getAllHotelPackages,
  getHotelPackagesBySearch,
  getHotelPackageById,
  updateHotelPackage,
  deleteHotelPackage,
} = require("../../Controllers/Hotel/hotelPackage.controller");

// ── GET routes: served from Redis cache (5 min TTL) ──────────────────────────
router.get("/search", cacheMiddleware("hotels", 300), getHotelPackagesBySearch);
router.get("/", cacheMiddleware("hotels", 300), getAllHotelPackages);
router.get("/:id", cacheMiddleware("hotels", 300), getHotelPackageById);

// ── Mutation routes: bust cache after write ───────────────────────────────────
router.post("/", async (req, res, next) => { await invalidateCache("hotels"); next(); }, createHotelPackage);
router.put("/:id", async (req, res, next) => { await invalidateCache("hotels"); next(); }, updateHotelPackage);
router.delete("/:id", async (req, res, next) => { await invalidateCache("hotels"); next(); }, deleteHotelPackage);

module.exports = router;
