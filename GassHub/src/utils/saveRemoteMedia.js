import { Alert } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';

function extFromMime(m) {
  if (!m) return 'bin';
  const s = String(m).toLowerCase();
  if (s.includes('jpeg') || s.includes('jpg')) return 'jpg';
  if (s.includes('png')) return 'png';
  if (s.includes('gif')) return 'gif';
  if (s.includes('webp')) return 'webp';
  if (s.includes('mp4')) return 'mp4';
  if (s.includes('webm')) return 'webm';
  if (s.includes('pdf')) return 'pdf';
  return 'bin';
}

/**
 * Download remote chat media and save to gallery (images/video) or open share sheet (other files).
 */
export async function saveRemoteMedia(url, displayName, mimeType, attachmentType) {
  if (!url) throw new Error('Missing URL');
  const safe = String(displayName || 'gasshub_download').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 48);
  const ext = extFromMime(mimeType || '');
  const base = FileSystem.cacheDirectory || FileSystem.documentDirectory || '';
  const dest = `${base}gass_${Date.now()}_${safe}.${ext}`;
  const { uri } = await FileSystem.downloadAsync(url, dest);

  const mime = String(mimeType || '');
  const isImage = attachmentType === 'image' || mime.startsWith('image/');
  const isVideo = attachmentType === 'video' || mime.startsWith('video/');

  if (isImage || isVideo) {
    const perm = await MediaLibrary.requestPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission needed', 'Allow access to Photos to save images and videos to your library.');
      throw new Error('permission_denied');
    }
    await MediaLibrary.saveToLibraryAsync(uri);
    Alert.alert('Saved', isVideo ? 'Video saved to your gallery.' : 'Image saved to your gallery.');
    return;
  }

  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(uri, {
      mimeType: mime || undefined,
      dialogTitle: displayName || 'Save file',
    });
  } else {
    Alert.alert('Downloaded', 'File saved to app cache. Open Files app to manage downloads.');
  }
}
