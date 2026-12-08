const express = require('express');
const {
  getConversationMessages,
  sendMessage,
  markMessagesAsRead,
  deleteMessages,
} = require('../controllers/messageController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);

router.get('/:conversationId', getConversationMessages);
router.post('/', sendMessage);
router.put('/:conversationId/read', markMessagesAsRead);
router.post('/delete', deleteMessages);

module.exports = router;