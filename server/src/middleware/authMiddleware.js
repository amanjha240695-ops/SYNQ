const jwt = require('jsonwebtoken');
const User = require('../models/User');

// Extract a named cookie value from the raw Cookie header without external dependencies
const parseCookieValue = (cookieHeader, targetName) => {
  if (!cookieHeader || typeof cookieHeader !== 'string') {
    return null;
  }

  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    if (key === targetName) {
      return decodeURIComponent(pair.slice(idx + 1).trim());
    }
  }

  return null;
};

// Protect private routes by verifying JWT from Bearer header or httpOnly cookie
const protect = async (req, res, next) => {
  let token = null;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  } else if (req.cookies && req.cookies.synq_token) {
    token = req.cookies.synq_token;
  } else if (req.headers.cookie) {
    token = parseCookieValue(req.headers.cookie, 'synq_token');
  }

  if (!token) {
    res.status(401);
    return next(new Error('Not authorized, no token provided'));
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    req.user = await User.findById(decoded.id).select('-password');

    if (!req.user) {
      res.status(401);
      return next(new Error('Not authorized, user not found'));
    }

    // Reject requests from suspended accounts even if a valid token exists
    if (req.user.isSuspended) {
      res.status(403);
      return next(new Error('Account suspended. Please contact an administrator.'));
    }

    return next();
  } catch (error) {
    res.status(401);
    return next(new Error('Not authorized, invalid or expired token'));
  }
};

module.exports = { protect };