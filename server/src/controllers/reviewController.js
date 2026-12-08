const Review = require('../models/Review');
const AppSetting = require('../models/AppSetting');

// Create a new user review from random popup, share flow, download section, or in-app prompt
const createReview = async (req, res, next) => {
  try {
    const { rating, category, source, comment } = req.body;

    if (!comment || !String(comment).trim()) {
      return res.status(400).json({
        success: false,
        message: 'Review comment is required.',
      });
    }

    const numericRating = Number(rating);
    if (!numericRating || numericRating < 1 || numericRating > 5) {
      return res.status(400).json({
        success: false,
        message: 'Rating must be between 1 and 5.',
      });
    }

    const review = await Review.create({
      user: req.user._id,
      rating: numericRating,
      category: category || 'enhancement',
      source: source || 'in_app',
      comment: String(comment).trim(),
    });

    const populatedReview = await review.populate('user', 'name username avatar');

    return res.status(201).json({
      success: true,
      message: 'Review submitted successfully.',
      data: { review: populatedReview },
    });
  } catch (error) {
    return next(error);
  }
};

// Increment download/share visit counter and return active review prompt settings
const trackDownloadVisit = async (req, res, next) => {
  try {
    const setting = await AppSetting.findOneAndUpdate(
      { key: 'global_config' },
      { $inc: { downloadVisits: 1 } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    return res.status(200).json({
      success: true,
      data: {
        downloadVisits: setting.downloadVisits,
        downloadReviewPromptEnabled: setting.downloadReviewPromptEnabled,
        randomReviewPopupEnabled: setting.randomReviewPopupEnabled,
      },
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  createReview,
  trackDownloadVisit,
};