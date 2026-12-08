const User = require('../models/User');
const ROLES = require('../constants/roles');
const generateToken = require('../utils/generateToken');
const generateUniqueUsername = require('../utils/generateUsername');
const sendResponse = require('../utils/apiResponse');
const { validateRegisterInput, validateLoginInput } = require('../validators/authValidator');

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

// Build consistent httpOnly cookie options for local and cross-origin production environments
const getAuthCookieOptions = () => {
  const isProduction = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? 'none' : 'lax',
    maxAge: THIRTY_DAYS_MS,
    path: '/',
  };
};

// Register a new user and generate a unique username
const registerUser = async (req, res, next) => {
  try {
    const { name, email, password, dateOfBirth, username: preferredUsername } = req.body;

    // Validate incoming fields
    const { isValid, errors } = validateRegisterInput({
      name,
      email,
      password,
      dateOfBirth,
      username: preferredUsername,
    });

    if (!isValid) {
      res.status(400);
      return next(new Error(errors.join(' ')));
    }

    const normalizedEmail = email.toLowerCase().trim();

    // Check if email already exists
    const emailExists = await User.findOne({ email: normalizedEmail });
    if (emailExists) {
      res.status(409);
      return next(new Error('An account with this email already exists.'));
    }

    // Use preferred username if provided and available; otherwise auto-generate one
    let finalUsername = '';
    if (preferredUsername && preferredUsername.trim()) {
      const sanitizedPreferred = preferredUsername.toLowerCase().trim();
      const usernameTaken = await User.findOne({ username: sanitizedPreferred });

      if (usernameTaken) {
        res.status(409);
        return next(new Error('This username is already taken. Please choose another or leave blank.'));
      }
      finalUsername = sanitizedPreferred;
    } else {
      finalUsername = await generateUniqueUsername(name);
    }

    // Create new user document (password is hashed automatically in User pre-save hook)
    const user = await User.create({
      name: name.trim(),
      username: finalUsername,
      email: normalizedEmail,
      password,
      dateOfBirth: new Date(dateOfBirth),
    });

    const token = generateToken(user._id, { role: user.role, scope: 'user' });
    res.cookie('synq_token', token, getAuthCookieOptions());

    return sendResponse(res, 201, true, 'Account created successfully', {
      user: {
        _id: user._id,
        name: user.name,
        username: user.username,
        email: user.email,
        dateOfBirth: user.dateOfBirth,
        avatar: user.avatar,
        bio: user.bio,
        role: user.role,
      },
      token,
    });
  } catch (error) {
    next(error);
  }
};

// Authenticate user via email or username and set httpOnly auth cookie
const loginUser = async (req, res, next) => {
  try {
    const { identifier, password } = req.body;

    const { isValid, errors } = validateLoginInput({ identifier, password });
    if (!isValid) {
      res.status(400);
      return next(new Error(errors.join(' ')));
    }

    const cleanIdentifier = identifier.toLowerCase().trim();

    // Find user by either email or unique username
    const user = await User.findOne({
      $or: [{ email: cleanIdentifier }, { username: cleanIdentifier }],
    }).select('+password');

    if (!user || !(await user.matchPassword(password))) {
      res.status(401);
      return next(new Error('Invalid credentials. Please check your email/username and password.'));
    }

    // Block login if the account was suspended by an administrator
    if (user.isSuspended) {
      res.status(403);
      return next(
        new Error(
          user.suspensionReason
            ? `Account suspended: ${user.suspensionReason}`
            : 'Your account has been suspended by an administrator.'
        )
      );
    }

    user.lastSeen = new Date();
    await user.save();

    const token = generateToken(user._id, { role: user.role, scope: 'user' });
    res.cookie('synq_token', token, getAuthCookieOptions());

    return sendResponse(res, 200, true, 'Login successful', {
      user: {
        _id: user._id,
        name: user.name,
        username: user.username,
        email: user.email,
        dateOfBirth: user.dateOfBirth,
        avatar: user.avatar,
        bio: user.bio,
        role: user.role,
      },
      token,
    });
  } catch (error) {
    next(error);
  }
};

// Clear authentication cookie on user logout
const logoutUser = async (req, res, next) => {
  try {
    const isProduction = process.env.NODE_ENV === 'production';
    res.clearCookie('synq_token', {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? 'none' : 'lax',
      path: '/',
    });

    return sendResponse(res, 200, true, 'Logged out successfully');
  } catch (error) {
    next(error);
  }
};

// Authenticate authorized administrators for the dedicated Admin Panel gate
const adminLogin = async (req, res, next) => {
  try {
    const identifier = req.body.identifier || req.body.email || '';
    const { password } = req.body;

    const { isValid, errors } = validateLoginInput({ identifier, password });
    if (!isValid) {
      res.status(400);
      return next(new Error(errors.join(' ')));
    }

    const cleanIdentifier = identifier.toLowerCase().trim();

    const adminUser = await User.findOne({
      $or: [{ email: cleanIdentifier }, { username: cleanIdentifier }],
    }).select('+password');

    if (!adminUser || adminUser.role !== ROLES.ADMIN) {
      res.status(403);
      return next(new Error('Access denied. Invalid admin credentials or insufficient role.'));
    }

    if (adminUser.isSuspended) {
      res.status(403);
      return next(new Error('This administrator account is currently suspended.'));
    }

    const isPasswordValid = await adminUser.matchPassword(password);
    if (!isPasswordValid) {
      res.status(401);
      return next(new Error('Invalid administrator credentials.'));
    }

    adminUser.lastSeen = new Date();
    await adminUser.save();

    const adminToken = generateToken(adminUser._id, {
      role: ROLES.ADMIN,
      scope: 'admin',
    });

    res.cookie('synq_admin_token', adminToken, getAuthCookieOptions());

    return sendResponse(res, 200, true, 'Admin authentication successful', {
      admin: {
        _id: adminUser._id,
        name: adminUser.name,
        username: adminUser.username,
        email: adminUser.email,
        avatar: adminUser.avatar,
        role: adminUser.role,
      },
      adminToken,
    });
  } catch (error) {
    next(error);
  }
};

// Get currently authenticated user's profile
const getCurrentUser = async (req, res, next) => {
  try {
    return sendResponse(res, 200, true, 'Authenticated user fetched', {
      user: req.user,
    });
  } catch (error) {
    next(error);
  }
};

// Check if a username is available during registration
const checkUsernameAvailability = async (req, res, next) => {
  try {
    const candidate = req.params.username.toLowerCase().trim();
    const existing = await User.findOne({ username: candidate });

    return sendResponse(res, 200, true, existing ? 'Username is taken' : 'Username is available', {
      available: !existing,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  registerUser,
  loginUser,
  logoutUser,
  adminLogin,
  getCurrentUser,
  checkUsernameAvailability,
};