import { useRef } from 'react';
import { Repeat, Repeat1, Shuffle, Volume2, VolumeX } from 'lucide-react';
import {
  cycleRepeat, nextTrack, previousTrack, setVolume, togglePlay, toggleShuffle, usePlayer,
} from '../lib/playerStore';
import { M3Loader } from './M3';

function SkipIcon({ back = false }: { back?: boolean }) {
  return (
    <svg width="38" height="24" viewBox="0 0 38 24" fill="currentColor" aria-hidden="true">
      <g transform={back ? 'translate(38 0) scale(-1 1)' : undefined}>
        {[0, 18].map(x => (
          <path key={x} transform={`translate(${x} 0)`} d="M1 3.6Q1 .4 4 2L18 10.1Q21 12 18 13.9L4 22Q1 23.6 1 20.4Z" />
        ))}
      </g>
    </svg>
  );
}

export function Transport() {
  const { isLoading, isPlaying, shuffle, repeatMode } = usePlayer();
  return (
    <div className="transport">
      <button className="mode" aria-label="Shuffle" aria-pressed={shuffle} onClick={toggleShuffle}>
        <Shuffle size={16} strokeWidth={2.7} />
      </button>
      <button aria-label="Previous" onClick={() => void previousTrack()}><SkipIcon back /></button>
      <button className="primary-play" aria-label={isPlaying ? 'Pause' : 'Play'} onClick={() => void togglePlay()}>
        {isLoading ? <M3Loader size={22} color="white" /> : (
          <svg width="34" height="34" viewBox="0 0 34 34" fill="currentColor" aria-hidden="true">
            {isPlaying ? <>
              <rect x="5" y="2" width="9" height="30" rx="2.5" />
              <rect x="20" y="2" width="9" height="30" rx="2.5" />
            </> : <path d="M5 3.8Q5 -.4 8.8 1.7L32 15Q35 17 32 19L8.8 32.3Q5 34.4 5 30.2Z" />}
          </svg>
        )}
      </button>
      <button aria-label="Next" onClick={() => void nextTrack()}><SkipIcon /></button>
      <button className="mode" aria-label={`Repeat ${repeatMode}`} aria-pressed={repeatMode !== 'off'} onClick={cycleRepeat}>
        {repeatMode === 'one' ? <Repeat1 size={16} /> : <Repeat size={16} strokeWidth={2.7} />}
      </button>
    </div>
  );
}

export function VolumeControl() {
  const { volume } = usePlayer();
  const previous = useRef(0.85);
  return (
    <div className="player-volume">
      <button aria-label={volume ? 'Mute' : 'Unmute'} onClick={() => {
        if (volume) previous.current = volume;
        setVolume(volume ? 0 : previous.current);
      }}>
        {volume ? <Volume2 fill="currentColor" /> : <VolumeX />}
      </button>
      <input className="player-range" type="range" aria-label="Volume" min="0" max="1" step="0.01"
        value={volume} style={{ backgroundSize: `${volume * 100}% 4px, 100% 4px` }}
        onChange={e => setVolume(e.currentTarget.valueAsNumber)} />
    </div>
  );
}
