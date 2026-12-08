const sharp = require('sharp');
const cloudinary = require('../config/cloudinary');

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Check whether Cloudinary returned a temporary gateway or timeout error
const isRetryableCloudinaryError = (error) => {
  const code = Number(error?.http_code || error?.statusCode || 0);
  return code === 502 || code === 503 || code === 504;
};

// Execute a single Cloudinary upload_stream attempt for a buffer or readable stream
const uploadSingleStreamAttempt = (source, folder, resourceType) => {
  return new Promise((resolve, reject) => {
    let settled = false;

    const finishOnce = (fn, value) => {
      if (settled) return;
      settled = true;
      fn(value);
    };

    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder,
        asset_folder: folder,
        resource_type: resourceType,
      },
      (error, result) => {
        if (error) {
          return finishOnce(reject, error);
        }
        return finishOnce(resolve, result);
      }
    );

    uploadStream.on('error', (streamErr) => {
      finishOnce(reject, streamErr);
    });

    if (Buffer.isBuffer(source)) {
      uploadStream.end(source);
      return;
    }

    if (source && typeof source.pipe === 'function') {
      source.on('error', (readErr) => {
        uploadStream.destroy();
        finishOnce(reject, readErr);
      });
      source.pipe(uploadStream);
      return;
    }

    finishOnce(reject, new Error('Invalid media source provided for Cloudinary upload.'));
  });
};

/**
 * Upload a raw buffer (such as a Sharp-processed sticker) to Cloudinary.
 * @param {Buffer} buffer - Image file buffer
 * @param {string} folder - Target Cloudinary folder
 * @returns {Promise<{ secure_url: string, public_id: string }>}
 */
const uploadBufferToCloudinary = (buffer, folder = 'synq_stickers') => {
  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder,
        asset_folder: folder,
        resource_type: 'image',
        format: 'png',
      },
      (error, result) => {
        if (error) return reject(error);
        resolve(result);
      }
    );

    uploadStream.end(buffer);
  });
};

/**
 * Stream media or documents to Cloudinary using a factory/stream/buffer with transient 5xx retries.
 * @param {Buffer|import('stream').Readable|(() => Buffer|import('stream').Readable)} sourceOrFactory
 * @param {string} folder - Target Cloudinary folder
 * @param {'image'|'video'|'raw'|'auto'} resourceType - Cloudinary resource type
 * @param {number} maxRetries - Retry count for transient 502/503/504 errors
 * @returns {Promise<{ secure_url: string, public_id: string, resource_type: string }>}
 */
const uploadMediaStreamToCloudinary = async (
  sourceOrFactory,
  folder = 'synq_chat_media',
  resourceType = 'image',
  maxRetries = 2
) => {
  let attempt = 0;

  while (true) {
    const source = typeof sourceOrFactory === 'function' ? sourceOrFactory() : sourceOrFactory;
    try {
      return await uploadSingleStreamAttempt(source, folder, resourceType);
    } catch (error) {
      if (attempt >= maxRetries || !isRetryableCloudinaryError(error)) {
        throw error;
      }
      attempt += 1;
      await wait(400 * attempt);
    }
  }
};

/**
 * Delete an asset from Cloudinary using its public_id.
 * @param {string} publicId - Cloudinary public identifier
 * @param {'image'|'video'|'raw'|'auto'} resourceType - Cloudinary resource type
 */
const deleteFromCloudinary = async (publicId, resourceType = 'image') => {
  if (!publicId) return null;

  try {
    return await cloudinary.uploader.destroy(publicId, {
      resource_type: resourceType,
    });
  } catch (error) {
    console.error(`Cloudinary deletion failed for ${publicId}:`, error.message);
    return null;
  }
};

/**
 * Generate an SVG overlay frame based on the selected sticker template name.
 * @param {string} template - Sticker frame identifier
 * @returns {Buffer} SVG buffer at 512x512 resolution
 */
const buildStickerOverlaySvg = (template = 'heart_frame') => {
  const overlays = {
    heart_frame: `
      <svg width="512" height="512" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
        <rect x="12" y="12" width="488" height="488" rx="64" fill="none" stroke="#14B8A6" stroke-width="18"/>
        <circle cx="436" cy="76" r="44" fill="#1E3A8A"/>
        <text x="436" y="90" font-size="42" text-anchor="middle" fill="#FFFFFF">❤️</text>
        <rect x="136" y="438" width="240" height="46" rx="23" fill="#1E3A8A"/>
        <text x="256" y="468" font-family="Arial, sans-serif" font-size="22" font-weight="bold" text-anchor="middle" fill="#FAF9F6">SYNQ LOVE</text>
      </svg>`,
    cool_vibes: `
      <svg width="512" height="512" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
        <rect x="12" y="12" width="488" height="488" rx="64" fill="none" stroke="#1E3A8A" stroke-width="18"/>
        <rect x="126" y="438" width="260" height="46" rx="23" fill="#14B8A6"/>
        <text x="256" y="468" font-family="Arial, sans-serif" font-size="22" font-weight="bold" text-anchor="middle" fill="#FFFFFF">COOL VIBES 😎</text>
      </svg>`,
    party_time: `
      <svg width="512" height="512" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
        <rect x="12" y="12" width="488" height="488" rx="64" fill="none" stroke="#F59E0B" stroke-width="18"/>
        <rect x="116" y="438" width="280" height="46" rx="23" fill="#1E3A8A"/>
        <text x="256" y="468" font-family="Arial, sans-serif" font-size="22" font-weight="bold" text-anchor="middle" fill="#FAF9F6">CELEBRATE 🎉</text>
      </svg>`,
    synq_badge: `
      <svg width="512" height="512" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
        <circle cx="256" cy="256" r="244" fill="none" stroke="#14B8A6" stroke-width="16"/>
        <rect x="156" y="442" width="200" height="42" rx="21" fill="#1E3A8A"/>
        <text x="256" y="470" font-family="Arial, sans-serif" font-size="20" font-weight="bold" text-anchor="middle" fill="#FAF9F6">SYNQ ORIGINAL</text>
      </svg>`,
  };

  const selectedSvg = overlays[template] || overlays.heart_frame;
  return Buffer.from(selectedSvg);
};

/**
 * Composite an uploaded user photo with a selected sticker frame at 512x512 px using Sharp.
 * @param {Buffer} photoBuffer - User uploaded image buffer
 * @param {string} template - Sticker template identifier
 * @returns {Promise<Buffer>} Composited 512x512 PNG buffer
 */
const composeCustomSticker = async (photoBuffer, template = 'heart_frame') => {
  const overlayBuffer = buildStickerOverlaySvg(template);

  // Apply rounded corners so sticker edges blend cleanly in chat
  const roundedMask = Buffer.from(
    `<svg width="512" height="512"><rect x="0" y="0" width="512" height="512" rx="64" ry="64"/></svg>`
  );

  const resizedPhoto = await sharp(photoBuffer, { limitInputPixels: 268402689 })
    .resize(512, 512, { fit: 'cover' })
    .composite([{ input: roundedMask, blend: 'dest-in' }])
    .png()
    .toBuffer();

  return await sharp(resizedPhoto)
    .composite([{ input: overlayBuffer, top: 0, left: 0 }])
    .png()
    .toBuffer();
};

module.exports = {
  uploadBufferToCloudinary,
  uploadMediaStreamToCloudinary,
  deleteFromCloudinary,
  composeCustomSticker,
};