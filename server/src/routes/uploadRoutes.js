const express = require('express');
const fs = require('fs');
const os = require('os');
const path = require('path');
const multer = require('multer');
const {
  uploadChatMedia,
  updateProfileAvatar,
  createCustomSticker,
  getUserStickers,
} = require('../controllers/uploadController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

// Ensure a dedicated temporary directory exists for streamed chat media uploads
const tempUploadDir = path.join(os.tmpdir(), 'synq-uploads');
fs.mkdirSync(tempUploadDir, { recursive: true });

// Allow images, videos, audio, PDFs, and standard document/archive formats
const ALLOWED_MEDIA_MIME_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'text/csv',
  'application/zip',
  'application/x-zip-compressed',
  'application/x-rar-compressed',
  'application/octet-stream',
]);

// Stream chat media and documents to disk temp files (max 25MB) to avoid RAM spikes
const mediaDiskStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, tempUploadDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase().slice(0, 10);
    const uniqueName = `synq_${Date.now()}_${Math.random().toString(36).slice(2, 9)}${ext}`;
    cb(null, uniqueName);
  },
});

const uploadMedia = multer({
  storage: mediaDiskStorage,
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const isMediaStream =
      file.mimetype.startsWith('image/') ||
      file.mimetype.startsWith('video/') ||
      file.mimetype.startsWith('audio/');

    if (isMediaStream || ALLOWED_MEDIA_MIME_TYPES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported file type for chat upload.'), false);
    }
  },
});

// Keep custom sticker source photos in memory (max 5MB) for Sharp processing
const uploadStickerPhoto = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed for custom stickers.'), false);
    }
  },
});

// Handle Multer size/file errors with HTTP 400 status instead of 500
const runUpload = (middleware) => (req, res, next) => {
  middleware(req, res, (err) => {
    if (!err) {
      return next();
    }
    res.status(400);
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      return next(new Error('Uploaded file exceeds the allowed size limit.'));
    }
    return next(err);
  });
};

router.use(protect);

router.post('/media', runUpload(uploadMedia.single('file')), uploadChatMedia);
router.put('/avatar', updateProfileAvatar);
router.post('/sticker', runUpload(uploadStickerPhoto.single('photo')), createCustomSticker);
router.get('/stickers', getUserStickers);

module.exports = router;