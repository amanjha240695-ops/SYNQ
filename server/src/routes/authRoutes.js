const express = require('express');
const {
  registerUser,
  loginUser,
  logoutUser,
  adminLogin,
  getCurrentUser,
  checkUsernameAvailability,
} = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

// Public authentication routes
router.post('/register', registerUser);
router.post('/login', loginUser);
router.post('/logout', logoutUser);
router.post('/admin-login', adminLogin);
router.get('/check-username/:username', checkUsernameAvailability);

// Protected authentication routes
router.get('/me', protect, getCurrentUser);

module.exports = router;