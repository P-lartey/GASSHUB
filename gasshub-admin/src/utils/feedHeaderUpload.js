import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { storage } from '../config/firebase';

/**
 * Upload an optional feed card header image to Firebase Storage.
 * @param {File} file
 * @param {string} collectionKey Firestore collection name (used in storage path)
 * @returns {Promise<string>} Download URL
 */
export async function uploadFeedHeaderImage(file, collectionKey) {
  if (!file) return '';
  const contentType = String(file.type || '');
  if (!contentType.startsWith('image/')) {
    throw new Error('Please choose an image file.');
  }
  const safe = String(file.name || 'image')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 80);
  const path = `feedHeaders/${collectionKey}/${Date.now()}_${safe}`;
  const storageRef = ref(storage, path);
  await uploadBytes(storageRef, file, { contentType: contentType || 'image/jpeg' });
  return getDownloadURL(storageRef);
}
