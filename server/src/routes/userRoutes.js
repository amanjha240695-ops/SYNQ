const express = require('express');
const {
  searchUsers,
  getUserProfile,
  updateUserProfile,
  toggleBlockUser,
  getBlockedUsers,
} = require('../controllers/userController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);

router.get('/search', searchUsers);
router.get('/blocked/list', getBlockedUsers);
router.put('/profile', updateUserProfile);
router.put('/block/:userId', toggleBlockUser);
router.get('/:identifier', getUserProfile);

module.exports = router;