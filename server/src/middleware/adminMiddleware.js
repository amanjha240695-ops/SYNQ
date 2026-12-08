const ROLES = require('../constants/roles');

// Restrict route access to authenticated, non-suspended administrators
const requireAdmin = (req, res, next) => {
  if (!req.user) {
    res.status(401);
    return next(new Error('Not authorized'));
  }

  if (req.user.isSuspended) {
    res.status(403);
    return next(new Error('Administrator account is suspended'));
  }

  if (req.user.role !== ROLES.ADMIN) {
    res.status(403);
    return next(new Error('Administrator access required'));
  }

  return next();
};

module.exports = { requireAdmin };