/**
 * 20 original notification sounds synthesized by scripts/generate-sounds.js (owned by the project).
 * The same WAV files are bundled natively via the expo-notifications config plugin so they can be
 * used as notification sounds (Android: per-channel; iOS: per-notification).
 */
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

export const SOUNDS = [
  { id: 'soft_bell', label: 'Soft Bell', asset: require('../../assets/sounds/soft_bell.wav') },
  { id: 'crystal', label: 'Crystal', asset: require('../../assets/sounds/crystal.wav') },
  { id: 'gentle_chime', label: 'Gentle Chime', asset: require('../../assets/sounds/gentle_chime.wav') },
  { id: 'digital_pulse', label: 'Digital Pulse', asset: require('../../assets/sounds/digital_pulse.wav') },
  { id: 'minimal_ping', label: 'Minimal Ping', asset: require('../../assets/sounds/minimal_ping.wav') },
  { id: 'warm_tone', label: 'Warm Tone', asset: require('../../assets/sounds/warm_tone.wav') },
  { id: 'double_tap', label: 'Double Tap', asset: require('../../assets/sounds/double_tap.wav') },
  { id: 'glass', label: 'Glass', asset: require('../../assets/sounds/glass.wav') },
  { id: 'ambient', label: 'Ambient', asset: require('../../assets/sounds/ambient.wav') },
  { id: 'classic_alert', label: 'Classic Alert', asset: require('../../assets/sounds/classic_alert.wav') },
  { id: 'soft_piano', label: 'Soft Piano', asset: require('../../assets/sounds/soft_piano.wav') },
  { id: 'calm', label: 'Calm', asset: require('../../assets/sounds/calm.wav') },
  { id: 'echo', label: 'Echo', asset: require('../../assets/sounds/echo.wav') },
  { id: 'drop', label: 'Drop', asset: require('../../assets/sounds/drop.wav') },
  { id: 'ripple', label: 'Ripple', asset: require('../../assets/sounds/ripple.wav') },
  { id: 'focus', label: 'Focus', asset: require('../../assets/sounds/focus.wav') },
  { id: 'reminder', label: 'Reminder', asset: require('../../assets/sounds/reminder.wav') },
  { id: 'bright', label: 'Bright', asset: require('../../assets/sounds/bright.wav') },
  { id: 'deep', label: 'Deep', asset: require('../../assets/sounds/deep.wav') },
  { id: 'urgent', label: 'Urgent', asset: require('../../assets/sounds/urgent.wav') },
] as const;

export type SoundId = (typeof SOUNDS)[number]['id'] | 'system' | 'silent';
export const soundFile = (id: string) => `${id}.wav`;
export const isCustomSound = (id: string) => SOUNDS.some((s) => s.id === id);

let player: AudioPlayer | null = null;
let modeSet = false;

/** Plays an in-app preview. Respects the silent switch on iOS. */
export async function previewSound(id: string) {
  const s = SOUNDS.find((x) => x.id === id);
  if (!s) return;
  try {
    if (!modeSet) {
      await setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' });
      modeSet = true;
    }
    player?.remove();
    player = createAudioPlayer(s.asset);
    player.play();
  } catch {}
}

export function stopPreview() {
  try { player?.pause(); player?.remove(); } catch {}
  player = null;
}
