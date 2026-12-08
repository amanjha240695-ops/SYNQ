const express = require('express');
const {
  accessOrCreateConversation,
  getUserConversations,
  toggleArchiveConversation,
} = require('../controllers/chatController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);

router.route('/').get(getUserConversations).post(accessOrCreateConversation);
router.put('/:conversationId/archive', toggleArchiveConversation);

module.exports = router;