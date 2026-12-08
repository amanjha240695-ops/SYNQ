require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');
const ROLES = require('../constants/roles');

// Promote an existing user to admin, or create a new admin user if not found
const run = async () => {
  try {
    const uri = process.env.MONGO_URI || process.env.MONGODB_URI;
    if (!uri) {
      console.error('Missing MONGO_URI or MONGODB_URI in environment');
      process.exit(1);
    }

    const email = (process.env.SEED_ADMIN_EMAIL || '').toLowerCase().trim();
    const password = process.env.SEED_ADMIN_PASSWORD || '';
    const name = (process.env.SEED_ADMIN_NAME || 'Synq Admin').trim();
    const username = (process.env.SEED_ADMIN_USERNAME || 'synq_admin').toLowerCase().trim();
    const dateOfBirth = process.env.SEED_ADMIN_DOB || '2000-01-01';

    if (!email || !password) {
      console.error('SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD are required');
      process.exit(1);
    }

    await mongoose.connect(uri);

    let user = await User.findOne({ email });

    if (user) {
      user.role = ROLES.ADMIN;
      user.isSuspended = false;
      user.suspendedAt = null;
      user.suspensionReason = '';
      user.password = password;
      await user.save();
      console.log('Promoted existing user to admin:', {
        id: user._id.toString(),
        email: user.email,
        username: user.username,
        role: user.role,
      });
    } else {
      user = await User.create({
        name,
        username,
        email,
        password,
        dateOfBirth: new Date(dateOfBirth),
        role: ROLES.ADMIN,
        isSuspended: false,
      });
      console.log('Created new admin user:', {
        id: user._id.toString(),
        email: user.email,
        username: user.username,
        role: user.role,
      });
    }

    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('Failed to seed admin user:', error.message);
    process.exit(1);
  }
};

run();