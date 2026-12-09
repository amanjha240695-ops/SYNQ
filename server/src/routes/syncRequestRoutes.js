const express = require('express');
const { protect } = require('../middleware/authMiddleware');
const {
  sendSyncRequest,
  getSyncRequests,
  respondToSyncRequest,
} = require('../controllers/syncRequestController');

const router = express.Router();

router.use(protect);

router.post('/', sendSyncRequest);
router.get('/', getSyncRequests);
router.put('/:requestId/respond', respondToSyncRequest);

module.exports = router;
