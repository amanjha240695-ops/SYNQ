import { openSynqDB } from '../indexedDB';

export const saveConversationsToLocal = async (conversations = []) => {
  if (!conversations.length) return;
  const db = await openSynqDB();
  const tx = db.transaction('conversations', 'readwrite');
  const store = tx.objectStore('conversations');
  conversations.forEach((conv) => store.put(conv));
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
};

export const getLocalConversations = async () => {
  const db = await openSynqDB();
  const tx = db.transaction('conversations', 'readonly');
  const store = tx.objectStore('conversations');
  const req = store.getAll();
  return new Promise((resolve, reject) => {
    req.onsuccess = () => {
      const list = req.result || [];
      list.sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0));
      resolve(list);
    };
    req.onerror = () => reject(req.error);
  });
};

export const saveMessagesToLocal = async (messages = []) => {
  if (!messages.length) return;
  const db = await openSynqDB();
  const tx = db.transaction('messages', 'readwrite');
  const store = tx.objectStore('messages');
  messages.forEach((msg) => {
    if (msg._id) store.put(msg);
  });
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
};

export const getLocalMessagesByConversation = async (conversationId) => {
  if (!conversationId) return [];
  const db = await openSynqDB();
  const tx = db.transaction('messages', 'readonly');
  const store = tx.objectStore('messages');
  const index = store.index('conversationId');
  const req = index.getAll(conversationId);
  return new Promise((resolve, reject) => {
    req.onsuccess = () => {
      const list = req.result || [];
      list.sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));
      resolve(list);
    };
    req.onerror = () => reject(req.error);
  });
};

export const deleteLocalMessagesByIds = async (ids = []) => {
  if (!ids.length) return;
  const db = await openSynqDB();
  const tx = db.transaction('messages', 'readwrite');
  const store = tx.objectStore('messages');
  ids.forEach((id) => store.delete(id));
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
};