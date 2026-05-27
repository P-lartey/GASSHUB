import { Audio } from 'expo-av';

/**
 * Chat send / incoming message UI “pop”.
 *
 * Uses Mixkit **Message pop alert** (preview MP3, sfx id 2354) — short mobile-style pop in the same
 * family as Snapchat-style chat pops. **Not** Snapchat’s proprietary asset; royalty-free under the
 * Mixkit License (commercial use OK, no attribution required): https://mixkit.co/license/#sfxFree
 * Source listing: https://mixkit.co/free-sound-effects/notification/
 */
let audioModePromise;
let sendSound;
let receiveSound;
let chatSoundsMuted = false;

/** Mutes send/receive UI pops (driven from CamChat profile + Firestore `chatSoundsMuted`). */
export function setChatSoundsMuted(muted) {
  chatSoundsMuted = Boolean(muted);
}

function ensureAudioMode() {
  if (!audioModePromise) {
    audioModePromise = Audio.setAudioModeAsync({
      playsInSilentModeIOS: true,
      allowsRecordingIOS: false,
      staysActiveInBackground: false,
      shouldDuckAndroid: true,
      playThroughEarpieceAndroid: false,
    }).catch(() => {});
  }
  return audioModePromise;
}

async function getSendSound() {
  await ensureAudioMode();
  if (!sendSound) {
    const { sound } = await Audio.Sound.createAsync(require('../../assets/sounds/mixkit_message_pop_preview.mp3'), {
      shouldPlay: false,
      volume: 0.48,
    });
    sendSound = sound;
  }
  return sendSound;
}

async function getReceiveSound() {
  await ensureAudioMode();
  if (!receiveSound) {
    const { sound } = await Audio.Sound.createAsync(require('../../assets/sounds/mixkit_message_pop_preview.mp3'), {
      shouldPlay: false,
      volume: 0.44,
    });
    receiveSound = sound;
  }
  return receiveSound;
}

/** Short UI tick when the current user sends a message or attachment. */
export async function playChatSendSound() {
  if (chatSoundsMuted) return;
  try {
    const s = await getSendSound();
    await s.replayAsync();
  } catch {
    /* ignore */
  }
}

/** Short UI tick when a new message from someone else lands in the thread. */
export async function playChatReceiveSound() {
  if (chatSoundsMuted) return;
  try {
    const s = await getReceiveSound();
    await s.replayAsync();
  } catch {
    /* ignore */
  }
}
