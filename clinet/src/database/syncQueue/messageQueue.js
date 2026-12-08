import { openSynqDB, STORES } from '../indexedDB';

/**
 * Adds an offline message to the pending synchronization queue in IndexedDB.
 * @param {object} pendingMessage
 */
export const enqueueOfflineMessage = async (pendingMessage) => {
  const db = await openSynqDB();
  const tx = db.transaction(STORES.PENDING_QUEUE, 'readwrite');
  tx.objectStore(STORES.PENDING_QUEUE).put(pendingMessage);

  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
};

/**
 * Fetches all queued offline messages waiting to be synced.
 * @returns {Promise<Array<object>>}
 */
export const getPendingOfflineMessages = async () => {
  const db = await openSynqDB();
  const tx = db.transaction(STORES.PENDING_QUEUE, 'readonly');
  const request = tx.objectStore(STORES.PENDING_QUEUE).getAll();

  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });
};

/**
 * Removes a successfully synced message from the pending queue.
 * @param {string} clientTempId
 */
export const removePendingOfflineMessage = async (clientTempId) => {
  const db = await openSynqDB();
  const tx = db.transaction(STORES.PENDING_QUEUE, 'readwrite');
  tx.objectStore(STORES.PENDING_QUEUE).delete(clientTempId);

  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
};