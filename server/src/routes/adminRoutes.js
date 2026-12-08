const express = require('express');
const { protect } = require('../middleware/authMiddleware');
const { requireAdmin } = require('../middleware/adminMiddleware');
const {
  getDashboardOverview,
  getAllReviews,
  getReports,
  getAppSettings,
  updateAppSettings,
} = require('../controllers/adminController');

const router = express.Router();

// Enforce authentication and administrator role across all admin endpoints
router.use(protect);
router.use(requireAdmin);

router.get('/overview', getDashboardOverview);
router.get('/reviews', getAllReviews);
router.get('/reports', getReports);
router.get('/settings', getAppSettings);
router.patch('/settings', updateAppSettings);

module.exports = router;