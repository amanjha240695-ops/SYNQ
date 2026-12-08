const fs = require('fs');
const User = require('../models/User');
const Sticker = require('../models/Sticker');
const cloudinary = require('../config/cloudinary');
const sendResponse = require('../utils/apiResponse');
const {
  uploadBufferToCloudinary,
  uploadMediaStreamToCloudinary,
  deleteFromCloudinary,
  composeCustomSticker,
} = require('../services/cloudinaryService');

const ALLOWED_UPLOAD_FOLDERS = new Set(['synq_chat_media', 'synq_avatars']);

// Verify image, video, and PDF signatures to catch forged MIME headers
const hasValidMediaSignature = (buffer, mimetype = '') => {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) {
    return false;
  }

  // Allow non-image/non-video documents and audio validated by multer MIME filter
  const isDocOrAudioMime =
    mimetype.startsWith('audio/') ||
    mimetype === 'application/pdf' ||
    mimetype.startsWith('application/vnd.') ||
    mimetype === 'application/msword' ||
    mimetype.startsWith('text/') ||
    mimetype.includes('zip') ||
    mimetype.includes('rar') ||
    mimetype === 'application/octet-stream';

  if (isDocOrAudioMime) {
    return true;
  }

  if (buffer.length < 12) {
    return false;
  }

  // JPEG: FF D8 FF
  const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  const isPng =
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a;

  // GIF87a / GIF89a
  const headerAscii = buffer.toString('ascii', 0, 12);
  const isGif = headerAscii.startsWith('GIF87a') || headerAscii.startsWith('GIF89a');

  // RIFF....WEBP
  const isWebp =
    buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP';

  // ISO BMFF / MP4 / MOV / HEIC / AVIF: ....ftyp
  const isIsoBmff = buffer.toString('ascii', 4, 8) === 'ftyp';

  // WebM / Matroska: 1A 45 DF A3
  const isWebm = buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3;

  return isJpeg || isPng || isGif || isWebp || isIsoBmff || isWebm;
};

// Read initial file bytes from disk to verify magic signature without buffering the entire file
const readHeaderBytes = async (filePath, length = 12) => {
  const handle = await fs.promises.open(filePath, 'r');
  try {
    const buffer = Buffer.alloc(length);
    const { bytesRead } = await handle.read(buffer, 0, length, 0);
    return bytesRead > 0 ? buffer.subarray(0, bytesRead) : null;
  } finally {
    await handle.close();
  }
};

// Remove temporary file from disk after upload finishes or fails
const removeTempFile = async (filePath) => {
  if (!filePath) return;
  try {
    await fs.promises.unlink(filePath);
  } catch {
    // Ignore cleanup errors if the file was already removed
  }
};

// Validate that a supplied avatar URL is a safe HTTPS Cloudinary URL
const isValidCloudinaryUrl = (url) => {
  if (typeof url !== 'string') return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' && parsed.hostname.endsWith('res.cloudinary.com');
  } catch {
    return false;
  }
};

// Verify that the avatar asset exists in Cloudinary and belongs to synq_avatars
const verifyAvatarAssetOnCloudinary = async (publicId) => {
  if (!publicId || typeof publicId !== 'string') {
    console.warn('Avatar verification skipped: missing or invalid public ID.');
    return false;
  }

  try {
    const resource = await cloudinary.api.resource(publicId, { resource_type: 'image' });

    // Temporary debug log: remove once the avatar flow is confirmed working
    console.log('Avatar verification resource:', {
      public_id: resource?.public_id,
      folder: resource?.folder,
      asset_folder: resource?.asset_folder,
      has_secure_url: Boolean(resource?.secure_url),
    });

    if (!resource) {
      return false;
    }

    const resourcePublicId = String(resource.public_id || '');
    const requestedPublicId = String(publicId);

    // The asset belongs to synq_avatars if its full public ID, its requested public ID,
    // or either of the folder fields points to that folder
    const folderMatch =
      resource.folder === 'synq_avatars' ||
      resource.asset_folder === 'synq_avatars' ||
      resourcePublicId.startsWith('synq_avatars/') ||
      requestedPublicId.startsWith('synq_avatars/');

    if (!folderMatch) {
      console.warn('Avatar verification failed: asset is outside synq_avatars.', {
        public_id: resourcePublicId,
        folder: resource.folder,
        asset_folder: resource.asset_folder,
      });
    }

    return folderMatch;
  } catch (error) {
    console.error('Avatar verification failed on Cloudinary:', error?.message || error);
    return false;
  }
};

/**
 * Upload chat media or documents by streaming disk temp file to Cloudinary.
 * Route: POST /api/upload/media
 * Access: Private
 */
const uploadChatMedia = async (req, res, next) => {
  const tempFilePath = req.file?.path;

  try {
    if (!req.file || !tempFilePath || req.file.size === 0) {
      res.status(400);
      return next(new Error('Please select a valid file to upload.'));
    }

    const headerBuffer = await readHeaderBytes(tempFilePath, 12);
    if (!hasValidMediaSignature(headerBuffer, req.file.mimetype)) {
      res.status(400);
      return next(new Error('Invalid or unsupported media file signature.'));
    }

    const requestedFolder = typeof req.body?.folder === 'string' ? req.body.folder.trim() : '';
    const targetFolder = ALLOWED_UPLOAD_FOLDERS.has(requestedFolder)
      ? requestedFolder
      : 'synq_chat_media';

    const isVideo = req.file.mimetype.startsWith('video/');
    const isImage = req.file.mimetype.startsWith('image/');
    const resourceType = isVideo ? 'video' : isImage ? 'image' : 'raw';

    // Provide a stream factory so transient Cloudinary 5xx retries can open a fresh stream
    const uploadResult = await uploadMediaStreamToCloudinary(
      () => fs.createReadStream(tempFilePath),
      targetFolder,
      resourceType
    );

    return sendResponse(res, 200, true, 'Media uploaded successfully', {
      secureUrl: uploadResult.secure_url,
      publicId: uploadResult.public_id,
      resourceType: uploadResult.resource_type,
      fileName: req.file.originalname || '',
      fileSize: req.file.size || 0,
    });
  } catch (error) {
    next(error);
  } finally {
    await removeTempFile(tempFilePath);
  }
};

/**
 * Update user's profile picture safely (deletes old Cloudinary asset only after new one succeeds).
 * Route: PUT /api/upload/avatar
 * Access: Private
 */
const updateProfileAvatar = async (req, res, next) => {
  try {
    const { avatarUrl, avatarPublicId } = req.body;

    if (!avatarUrl || !avatarPublicId) {
      res.status(400);
      return next(new Error('New avatar URL and public ID are required.'));
    }

    const normalizedPublicId = avatarPublicId.trim();
    const normalizedAvatarUrl = avatarUrl.trim();

    if (typeof avatarPublicId !== 'string' || !/^[a-zA-Z0-9_/-]+$/.test(normalizedPublicId)) {
      res.status(400);
      return next(new Error('Invalid avatar public ID format.'));
    }

    if (!isValidCloudinaryUrl(normalizedAvatarUrl)) {
      res.status(400);
      return next(new Error('Avatar URL must be a valid Cloudinary HTTPS URL.'));
    }

    const isVerifiedAsset = await verifyAvatarAssetOnCloudinary(normalizedPublicId);
    if (!isVerifiedAsset) {
      res.status(403);
      return next(new Error('Avatar asset is not verified in the allowed upload folder.'));
    }

    const user = await User.findById(req.user._id);
    if (!user) {
      res.status(404);
      return next(new Error('User not found.'));
    }

    const previousPublicId = user.avatarPublicId;

    // Save the newly uploaded Cloudinary image first
    user.avatar = normalizedAvatarUrl;
    user.avatarPublicId = normalizedPublicId;
    await user.save();

    // Delete the previous profile image from Cloudinary after database update succeeds
    if (previousPublicId && previousPublicId !== normalizedPublicId) {
      try {
        await deleteFromCloudinary(previousPublicId, 'image');
      } catch (cloudErr) {
        console.error('Failed to delete previous avatar from Cloudinary:', cloudErr.message);
      }
    }

    return sendResponse(res, 200, true, 'Profile picture updated successfully', {
      avatar: user.avatar,
      avatarPublicId: user.avatarPublicId,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Generate a 512x512 custom sticker by compositing user photo + sticker frame using Sharp.
 * Route: POST /api/upload/sticker
 * Access: Private
 */
const createCustomSticker = async (req, res, next) => {
  try {
    if (!req.file || !req.file.buffer || req.file.buffer.length === 0) {
      res.status(400);
      return next(new Error('Please upload a photo to generate a custom sticker.'));
    }

    if (!hasValidMediaSignature(req.file.buffer, req.file.mimetype)) {
      res.status(400);
      return next(new Error('Invalid or unsupported image file signature.'));
    }

    const template = req.body.template || 'heart_frame';
    const stickerName = req.body.name || 'Custom Sticker';

    // Fuse uploaded image with selected frame using Sharp (no AI)
    const compositedBuffer = await composeCustomSticker(req.file.buffer, template);

    // Upload composited sticker to Cloudinary
    const uploadResult = await uploadBufferToCloudinary(compositedBuffer, 'synq_stickers');

    const sticker = await Sticker.create({
      owner: req.user._id,
      name: stickerName,
      imageUrl: uploadResult.secure_url,
      publicId: uploadResult.public_id,
      isCustom: true,
    });

    return sendResponse(res, 201, true, 'Custom sticker created successfully', { sticker });
  } catch (error) {
    next(error);
  }
};

/**
 * Fetch user's custom stickers.
 * Route: GET /api/upload/stickers
 * Access: Private
 */
const getUserStickers = async (req, res, next) => {
  try {
    const customStickers = await Sticker.find({ owner: req.user._id }).sort({ createdAt: -1 });

    return sendResponse(res, 200, true, 'Stickers fetched successfully', {
      stickers: customStickers,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  uploadChatMedia,
  updateProfileAvatar,
  createCustomSticker,
  getUserStickers,
};