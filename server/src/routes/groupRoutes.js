const express = require('express');
const {
  createGroup,
  renameGroup,
  addGroupMembers,
  removeGroupMember,
  toggleGroupAdmin,
  getConversationSharedAssets,
} = require('../controllers/groupController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);

router.post('/', createGroup);
router.put('/:groupId/rename', renameGroup);
router.post('/:groupId/members', addGroupMembers);
router.delete('/:groupId/members/:memberId', removeGroupMember);
router.put('/:groupId/admins/:memberId', toggleGroupAdmin);
router.get('/:conversationId/shared-assets', getConversationSharedAssets);

module.exports = router;