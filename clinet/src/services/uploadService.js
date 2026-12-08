import api from './api';

export const uploadService = {
  /**
   * Upload chat media or documents through the authenticated backend endpoint.
   * Supports an optional AbortSignal to cancel in-flight uploads.
   *
   * Accepted call styles:
   *   uploadMediaToCloudinary(file, onProgress)
   *   uploadMediaToCloudinary(file, onProgress, signal, folder)
   *   uploadMediaToCloudinary(file, onProgress, folder)
   */
  uploadMediaToCloudinary: async (file, onProgress, signalOrFolder, maybeFolder) => {
    if (!file) {
      throw new Error('Please select a valid file to upload.');
    }

    // Allow the third argument to be either an AbortSignal or a folder name string
    let signal;
    let folder = 'synq_chat_media';

    if (typeof signalOrFolder === 'string') {
      folder = signalOrFolder;
    } else if (signalOrFolder && typeof signalOrFolder.addEventListener === 'function') {
      signal = signalOrFolder;
    }

    if (typeof maybeFolder === 'string' && maybeFolder.trim()) {
      folder = maybeFolder;
    }

    const formData = new FormData();
    formData.append('file', file);
    if (folder) {
      formData.append('folder', folder);
    }

    try {
      const { data } = await api.post('/upload/media', formData, {
        signal,
        onUploadProgress: (progressEvent) => {
          if (onProgress && progressEvent.total) {
            const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
            onProgress(percent);
          }
        },
      });

      const payload = data?.data || data || {};

      return {
        secureUrl: payload.secureUrl,
        publicId: payload.publicId,
        resourceType: payload.resourceType,
        fileName: payload.fileName || file.name || '',
        fileSize: payload.fileSize || file.size || 0,
      };
    } catch (error) {
      if (axios.isCancel(error) || error.name === 'CanceledError' || error.code === 'ERR_CANCELED') {
        const cancelErr = new Error('Upload cancelled by user', { cause: error });
        cancelErr.isCanceled = true;
        throw cancelErr;
      }

      const serverMsg = error.response?.data?.message || '';
      throw new Error(serverMsg || error.message || 'File upload failed', { cause: error });
    }
  },

  saveProfileAvatar: async ({ avatarUrl, avatarPublicId }) => {
    try {
      const { data } = await api.put('/upload/avatar', { avatarUrl, avatarPublicId });
      return data;
    } catch (error) {
      const serverMsg = error.response?.data?.message || '';
      throw new Error(serverMsg || error.message || 'Failed to update profile avatar', {
        cause: error,
      });
    }
  },

  createCustomSticker: async (file, template, name = 'Custom Sticker') => {
    const formData = new FormData();
    formData.append('photo', file);
    formData.append('template', template);
    formData.append('name', name);

    const { data } = await api.post('/upload/sticker', formData);
    return data;
  },

  getUserStickers: async () => {
    const { data } = await api.get('/upload/stickers');
    return data;
  },
};