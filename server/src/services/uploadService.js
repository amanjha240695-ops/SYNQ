import api from './api';

export const uploadService = {
  /**
   * Upload chat media, documents, or profile avatars through the backend to Cloudinary.
   */
  uploadMediaToCloudinary: async (file, onProgress, folder = 'synq_chat_media') => {
    if (!file) {
      throw new Error('Please select a valid file to upload.');
    }

    const formData = new FormData();
    formData.append('file', file);
    if (folder) {
      formData.append('folder', folder);
    }

    try {
      const { data } = await api.post('/upload/media', formData, {
        onUploadProgress: (progressEvent) => {
          if (onProgress && progressEvent.total) {
            const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
            onProgress(percent);
          }
        },
      });

      const payload = data?.data || data || {};
      if (!data?.success || !payload.secureUrl) {
        throw new Error(data?.message || 'Media upload failed.');
      }

      return {
        secureUrl: payload.secureUrl,
        publicId: payload.publicId,
        resourceType: payload.resourceType,
        fileName: payload.fileName || file.name || '',
        fileSize: payload.fileSize || file.size || 0,
      };
    } catch (error) {
      const serverMsg = error.response?.data?.message || '';
      throw new Error(serverMsg || error.message || 'Media upload failed.', { cause: error });
    }
  },

  /**
   * Persist verified Cloudinary avatar URL and public ID on the user profile.
   */
saveProfileAvatar: async ({ avatarUrl, avatarPublicId }) => {
    const cleanUrl = typeof avatarUrl === 'string' ? avatarUrl.trim() : '';
    const cleanPublicId = typeof avatarPublicId === 'string' ? avatarPublicId.trim() : '';

    if (!cleanUrl || !cleanPublicId) {
      throw new Error('Avatar URL and public ID are required to update profile picture.');
    }

    try {
      const { data } = await api.put('/upload/avatar', {
        avatarUrl: cleanUrl,
        avatarPublicId: cleanPublicId,
      });

      if (data && data.success === false) {
        throw new Error(data.message || 'Failed to update profile avatar.');
      }

      return data;
    } catch (error) {
      const serverMsg = error.response?.data?.message || '';
      throw new Error(serverMsg || error.message || 'Failed to update profile avatar.', {
        cause: error,
      });
    }
  },
  /**
   * Generate a 512x512 custom sticker using a selected frame template.
   */
  createCustomSticker: async (file, template, name = 'Custom Sticker') => {
    const formData = new FormData();
    formData.append('photo', file);
    formData.append('template', template);
    formData.append('name', name);

    try {
      const { data } = await api.post('/upload/sticker', formData);
      if (!data?.success) {
        throw new Error(data?.message || 'Failed to create custom sticker.');
      }
      return data;
    } catch (error) {
      const serverMsg = error.response?.data?.message || '';
      throw new Error(serverMsg || error.message || 'Failed to create custom sticker.', {
        cause: error,
      });
    }
  },

  /**
   * Fetch custom stickers owned by the authenticated user.
   */
  getUserStickers: async () => {
    try {
      const { data } = await api.get('/upload/stickers');
      return data;
    } catch (error) {
      const serverMsg = error.response?.data?.message || '';
      throw new Error(serverMsg || error.message || 'Failed to fetch stickers.', {
        cause: error,
      });
    }
  },
};