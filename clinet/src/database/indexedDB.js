const DB_NAME = 'synq_offline_db';
const DB_VERSION = 1;

export const STORES = {
  MESSAGES: 'messages',
  CONVERSATIONS: 'conversations',
  PENDING_QUEUE: 'pendingQueue',
};

/**
 * Opens and initializes the IndexedDB database for offline chat history and message queuing.
 * @returns {Promise<IDBDatabase>}
 */
export const openSynqDB = () => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;

      if (!db.objectStoreNames.contains(STORES.MESSAGES)) {
        const msgStore = db.createObjectStore(STORES.MESSAGES, { keyPath: '_id' });
        msgStore.createIndex('conversationId', 'conversationId', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORES.CONVERSATIONS)) {
        db.createObjectStore(STORES.CONVERSATIONS, { keyPath: '_id' });
      }

      if (!db.objectStoreNames.contains(STORES.PENDING_QUEUE)) {
        db.createObjectStore(STORES.PENDING_QUEUE, { keyPath: 'clientTempId' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
};