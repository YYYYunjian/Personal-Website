import { useEffect, useState } from 'react';

export function timestamp(seconds: number) {
  const n = Math.round(seconds);
  return String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
}

type Film = HTMLVideoElement & { webkitEnterFullscreen?: () => void };

export function FilmControls({ clip }: { clip: Film }) {
  const [position, setPosition] = useState(0);
  const [paused, setPaused] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [native, setNative] = useState(false);
  const length = Number.isFinite(clip.duration) ? clip.duration : 0;
  const fallback = () => {
    clip.controls = true;
    setNative(true);
  };
  useEffect(() => {
    const update = () => setPosition(clip.currentTime);
    const status = () => setPaused(clip.paused);
    const full = () => setExpanded(document.fullscreenElement === clip.parentElement);
    update();
    status();
    full();
    clip.addEventListener('timeupdate', update);
    clip.addEventListener('pause', status);
    clip.addEventListener('play', status);
    document.addEventListener('fullscreenchange', full);
    return () => {
      clip.removeEventListener('timeupdate', update);
      clip.removeEventListener('pause', status);
      clip.removeEventListener('play', status);
      document.removeEventListener('fullscreenchange', full);
    };
  }, [clip]);

  const fullscreen = async () => {
    try {
      if (expanded) await document.exitFullscreen();
      else if (document.fullscreenEnabled) await clip.parentElement!.requestFullscreen();
      else if (clip.webkitEnterFullscreen) clip.webkitEnterFullscreen();
      else fallback();
    } catch { fallback(); }
  };
  if (native) return null;
  return (
    <div className="film-controls" role="group" aria-label="视频控制">
      <button aria-label={paused ? '继续播放' : '暂停'} onClick={() => {
        if (clip.paused) clip.play().catch(fallback);
        else clip.pause();
      }}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d={paused ? 'M7 4 21 12 7 20Z' : 'M6 5h4v14H6ZM14 5h4v14h-4Z'} fill="currentColor" />
        </svg>
      </button>
      <span>{timestamp(position)}</span>
      <input aria-label="播放进度" type="range" min={0} max={length} value={Math.min(position, length)}
        step={0.05} aria-valuetext={timestamp(position) + ' / ' + timestamp(length)}
        style={{ '--watched': (length ? 100 * position / length : 0) + '%' } as React.CSSProperties}
        onChange={e => {
          const seconds = e.currentTarget.valueAsNumber;
          setPosition(seconds);
          clip.currentTime = seconds;
        }} />
      <span>{timestamp(length)}</span>
      <button aria-label={expanded ? '退出全屏' : '全屏观看'} onClick={fullscreen}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d={expanded ? 'M9 3v6H3m18 0h-6V3m0 18v-6h6M3 15h6v6' : 'M3 9V3h6M15 3h6v6m0 6v6h-6M9 21H3v-6'}
            fill="none" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      </button>
    </div>
  );
}
