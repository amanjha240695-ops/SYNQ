const jwt = require('jsonwebtoken');

// Generate a signed JWT token with optional scope or role claims
const generateToken = (userId, extraClaims = {}) => {
  return jwt.sign(
    {
      id: userId,
      ...extraClaims,
    },
    process.env.JWT_SECRET,
    {
      expiresIn: process.env.JWT_EXPIRE || '30d',
    }
  );
};

module.exports = generateToken;