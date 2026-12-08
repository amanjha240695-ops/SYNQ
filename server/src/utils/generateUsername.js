const crypto = require('crypto');
const User = require('../models/User');

/**
 * Generates a unique lowercase username from the user's name plus a random alphanumeric suffix.
 * Never incorporates passwords or sensitive credentials.
 * @param {string} name - User's full name
 * @returns {Promise<string>} Guaranteed unique username
 */
const generateUniqueUsername = async (name) => {
  // Sanitize name: lowercase, keep alphanumeric characters only, fallback to 'user'
  const cleanBase =
    name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 12) || 'user';

  let isUnique = false;
  let candidateUsername = '';

  while (!isUnique) {
    // Generate 4 random alphanumeric characters
    const suffix = crypto.randomBytes(2).toString('hex');
    candidateUsername = `${cleanBase}_${suffix}`;

    const existingUser = await User.findOne({ username: candidateUsername });
    if (!existingUser) {
      isUnique = true;
    }
  }

  return candidateUsername;
};

module.exports = generateUniqueUsername;