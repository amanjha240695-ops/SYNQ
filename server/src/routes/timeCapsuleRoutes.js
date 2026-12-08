const express = require('express');
const {
  createTimeCapsule,
  addCapsuleContribution,
  getConversationCapsules,
  updateTimeCapsule,
  cancelTimeCapsule,
  markCapsuleRevealSeen,
} = require('../controllers/timeCapsuleController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);

router.post('/', createTimeCapsule);
router.post('/:capsuleId/contribute', addCapsuleContribution);
router.get('/:conversationId', getConversationCapsules);
router.put('/:capsuleId', updateTimeCapsule);
router.delete('/:capsuleId', cancelTimeCapsule);
router.put('/:capsuleId/seen', markCapsuleRevealSeen);

module.exports = router;