import AsyncStorage from '@react-native-async-storage/async-storage';
import type { TrackItem } from './PlayerSheet';

const PLAYBACK_STATE_KEY = '@adeline/playback-state';

export type PersistedPlayback = {
  track: TrackItem;
  positionSec: number;
  wasPlaying: boolean;
  updatedAt: number;
};

export async function loadPlaybackState(): Promise<PersistedPlayback | null> {
  try {
    const value = await AsyncStorage.getItem(PLAYBACK_STATE_KEY);
    if (!value) return null;
    const state = JSON.parse(value) as PersistedPlayback;
    if (!state.track?.id || !Number.isFinite(state.positionSec)) return null;
    return state;
  } catch {
    return null;
  }
}

export async function savePlaybackState(state: PersistedPlayback): Promise<void> {
  try {
    await AsyncStorage.setItem(PLAYBACK_STATE_KEY, JSON.stringify(state));
  } catch {
    return;
  }
}
