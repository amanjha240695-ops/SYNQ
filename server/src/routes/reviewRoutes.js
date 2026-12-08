const express = require('express');
const { createReview, trackDownloadVisit } = require('../controllers/reviewController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

// Submit a user review for app enhancement feedback
router.post('/', protect, createReview);

// Track download/share visits and check active review prompt flags
router.post('/download-visit', protect, trackDownloadVisit);

module.exports = router;