import { CLOUDINARY_CLOUD_NAME, CLOUDINARY_UPLOAD_PRESET } from '../utils/constants';

const cleanCloudName = (CLOUDINARY_CLOUD_NAME || '').trim();
const cleanPreset = (CLOUDINARY_UPLOAD_PRESET || '').trim();

export const CLOUDINARY_CONFIG = {
  cloudName: cleanCloudName,
  uploadPreset: cleanPreset,
  uploadUrl: `https://api.cloudinary.com/v1_1/${cleanCloudName}/auto/upload`,
};

/**
 * Transforms a Cloudinary image URL to serve a clean circular cropped avatar.
 * @param {string} url - Original Cloudinary secure_url
 * @param {number} size - Pixel width and height
 * @returns {string}
 */
export const getCircularAvatarUrl = (url, size = 128) => {
  if (!url) return '';
  if (!url.includes('/upload/')) return url;
  return url.replace('/upload/', `/upload/c_fill,g_face,w_${size},h_${size},r_max/`);
};