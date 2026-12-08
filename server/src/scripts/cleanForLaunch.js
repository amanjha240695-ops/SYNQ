require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const User = require('../models/User');
const { deleteFromCloudinary } = require('../services/cloudinaryService');

const PRESERVED_ADMIN_EMAIL = 'adminsynq@gmail.com';
const PRESERVED_COLLECTIONS = new Set(['users', 'appsettings']);
const DRY_RUN = process.env.DRY_RUN !== 'false';
const CLEAN_CLOUDINARY = process.env.CLEAN_CLOUDINARY === 'true';

const cleanForLaunch = async () => {
  await connectDB();

  try {
    const adminUser = await User.findOne({
      email: PRESERVED_ADMIN_EMAIL,
      role: 'admin',
    });

    if (!adminUser) {
      throw new Error(`Admin user (${PRESERVED_ADMIN_EMAIL}) with role "admin" not found.`);
    }

    const nonAdminUsers = await User.find({ _id: { $ne: adminUser._id } }).select(
      '_id email username avatarPublicId'
    );

    console.log(`Preserving Admin: ${adminUser.email} (@${adminUser.username})`);
    console.log(`Non-admin users found: ${nonAdminUsers.length}`);

    if (CLEAN_CLOUDINARY) {
      const protectedPublicIds = new Set([adminUser.avatarPublicId].filter(Boolean));
      const publicIdsToDelete = nonAdminUsers
        .map((u) => u.avatarPublicId)
        .filter((id) => id && !protectedPublicIds.has(id));

      for (const publicId of publicIdsToDelete) {
        if (!DRY_RUN) {
          await deleteFromCloudinary(publicId, 'image');
        }
      }
      console.log(`Cloudinary test avatars to remove: ${publicIdsToDelete.length}`);
    }

    // Collect non-preserved application collections dynamically
    const db = mongoose.connection.db;
    const collections = await db.listCollections().toArray();
    const targetCollections = collections
      .map((c) => c.name)
      .filter((name) => !PRESERVED_COLLECTIONS.has(name) && !name.startsWith('system.'));

    if (DRY_RUN) {
      const summary = {
        usersToDelete: nonAdminUsers.length,
        preservedAdmin: adminUser.email,
        preservedCollections: Array.from(PRESERVED_COLLECTIONS),
      };

      for (const name of targetCollections) {
        summary[`${name}ToDelete`] = await db.collection(name).countDocuments({});
      }

      console.log('--- DRY RUN SUMMARY (Nothing deleted) ---');
      console.log(summary);
      console.log('Run with DRY_RUN=false to execute cleanup.');
      return;
    }

    const summary = {
      preservedAdmin: adminUser.email,
    };

    for (const name of targetCollections) {
      const res = await db.collection(name).deleteMany({});
      summary[`deleted_${name}`] = res.deletedCount;
    }

    // Remove all non-admin users while keeping the preserved admin account intact
    const deletedUsers = await User.deleteMany({ _id: { $ne: adminUser._id } });
    summary.deleted_users = deletedUsers.deletedCount;

    console.log('--- LAUNCH CLEANUP COMPLETE ---');
    console.log(summary);
  } finally {
    await mongoose.connection.close();
  }
};

cleanForLaunch().catch((err) => {
  console.error('Launch cleanup failed:', err.message);
  process.exit(1);
});