const express = require('express');
const router = express.Router();
const { cacheMiddleware, invalidateCache } = require('../../middlewares/cache.middleware');

const {
  createPackage,
  getAllPackages,
  getPackageById,
  updatePackage,
  deletePackage
} = require('../../Controllers/Packages/package.controller');

// ── GET routes: served from Redis cache (5 min TTL) ──────────────────────────

// @desc    Get all packages
// @route   GET /api/packages
// @access  Public
router.get('/', cacheMiddleware('packages', 300), getAllPackages);

// @desc    Get single package by ID
// @route   GET /api/packages/:id
// @access  Public
router.get('/:id', cacheMiddleware('packages', 300), getPackageById);

// ── Mutation routes: bust cache after write ───────────────────────────────────

// @desc    Create a new package
// @route   POST /api/packages
// @access  Private/Admin
router.post('/', async (req, res, next) => {
  await invalidateCache('packages');
  next();
}, createPackage);

// @desc    Update a package
// @route   PUT /api/packages/:id
router.put('/:id', async (req, res, next) => {
  await invalidateCache('packages');
  next();
}, updatePackage);

// @desc    Delete a package
// @route   DELETE /api/packages/:id
router.delete('/:id', async (req, res, next) => {
  await invalidateCache('packages');
  next();
}, deletePackage);

module.exports = router;