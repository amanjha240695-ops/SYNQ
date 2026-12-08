const User = require('../models/User');
const Review = require('../models/Review');
const AppSetting = require('../models/AppSetting');

const getOrCreateGlobalSetting = async () => {
  let setting = await AppSetting.findOne({ key: 'global_config' });
  if (!setting) {
    setting = await AppSetting.create({ key: 'global_config' });
  }
  return setting;
};

// Return summary stats for total users, active users, downloads, and reviews
const getDashboardOverview = async (req, res, next) => {
  try {
    const [totalUsers, activeUsers, totalReviews, ratingAgg, setting] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ isOnline: true }),
      Review.countDocuments(),
      Review.aggregate([
        {
          $group: {
            _id: null,
            avgRating: { $avg: '$rating' },
          },
        },
      ]),
      getOrCreateGlobalSetting(),
    ]);

    const averageRating = ratingAgg[0]?.avgRating ? Number(ratingAgg[0].avgRating.toFixed(1)) : 0;

    return res.status(200).json({
      success: true,
      data: {
        stats: {
          totalUsers,
          activeUsers,
          downloadVisits: setting.downloadVisits || 0,
          totalReviews,
          averageRating,
        },
      },
    });
  } catch (error) {
    return next(error);
  }
};

// Fetch user reviews with optional rating and trigger source filters
const getAllReviews = async (req, res, next) => {
  try {
    const { rating, source } = req.query;
    const filter = {};

    if (rating && rating !== 'all') {
      filter.rating = Number(rating);
    }
    if (source && source !== 'all') {
      filter.source = source;
    }

    const reviews = await Review.find(filter)
      .populate('user', 'name username avatar')
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      data: { reviews },
    });
  } catch (error) {
    return next(error);
  }
};

// Return report rows summarizing active users, download visits, and reviews
const getReports = async (req, res, next) => {
  try {
    const [totalUsers, activeUsers, totalReviews, setting] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ isOnline: true }),
      Review.countDocuments(),
      getOrCreateGlobalSetting(),
    ]);

    const reports = [
      {
        id: 'current-snapshot',
        period: 'Live Platform Snapshot',
        activeUsers,
        downloadVisits: setting.downloadVisits || 0,
        reviewsCount: totalReviews,
        status: totalUsers > 0 ? 'Active' : 'Idle',
      },
    ];

    return res.status(200).json({
      success: true,
      data: { reports },
    });
  } catch (error) {
    return next(error);
  }
};

// Fetch global app settings for review popups and download prompts
const getAppSettings = async (req, res, next) => {
  try {
    const setting = await getOrCreateGlobalSetting();

    return res.status(200).json({
      success: true,
      data: {
        settings: {
          randomReviewPopupEnabled: setting.randomReviewPopupEnabled,
          downloadReviewPromptEnabled: setting.downloadReviewPromptEnabled,
          downloadVisits: setting.downloadVisits,
        },
      },
    });
  } catch (error) {
    return next(error);
  }
};

// Update global app settings from the Admin Panel
const updateAppSettings = async (req, res, next) => {
  try {
    const allowedUpdates = {};
    if (typeof req.body.randomReviewPopupEnabled === 'boolean') {
      allowedUpdates.randomReviewPopupEnabled = req.body.randomReviewPopupEnabled;
    }
    if (typeof req.body.downloadReviewPromptEnabled === 'boolean') {
      allowedUpdates.downloadReviewPromptEnabled = req.body.downloadReviewPromptEnabled;
    }

    const setting = await AppSetting.findOneAndUpdate(
      { key: 'global_config' },
      { $set: allowedUpdates },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    return res.status(200).json({
      success: true,
      message: 'App settings updated.',
      data: {
        settings: {
          randomReviewPopupEnabled: setting.randomReviewPopupEnabled,
          downloadReviewPromptEnabled: setting.downloadReviewPromptEnabled,
          downloadVisits: setting.downloadVisits,
        },
      },
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getDashboardOverview,
  getAllReviews,
  getReports,
  getAppSettings,
  updateAppSettings,
};