import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

export function ImageViewer({ images, title, index, onStep, onClose }: {
  images: string[]; title: string; index: number; onStep: (step: number) => void; onClose: () => void;
}) {
  const touch = useRef<{ x: number; y: number } | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.documentElement.style.overflow;
    const videos = [...document.querySelectorAll('video')].filter(video => !video.paused);
    videos.forEach(video => video.pause());
    document.documentElement.style.overflow = 'hidden';
    close.current?.focus({ preventScroll: true });
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); onClose(); }
      if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        event.preventDefault();
        onStep(event.key === 'ArrowRight' ? 1 : -1);
      }
      if (event.key === 'Tab') {
        const buttons = [...panel.current!.querySelectorAll<HTMLElement>('button:not(:disabled), a[href]')];
        const first = buttons[0], last = buttons[buttons.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    };
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('keydown', key);
      document.documentElement.style.overflow = overflow;
      if (previous?.isConnected) previous.focus({ preventScroll: true });
      videos.forEach(video => { if (video.isConnected) video.play().catch(() => {}); });
    };
  }, [onClose, onStep]);

  return createPortal(
    <div className="image-viewer" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="viewer-panel" role="dialog" aria-modal="true" aria-label={`${title}图片预览`} ref={panel}>
        <header className="viewer-header">
          <div><span>细观 · 作品画册</span><h2>{title}</h2></div>
          <button ref={close} className="viewer-close" onClick={onClose} aria-label="关闭图片预览"><span>收卷</span><b aria-hidden="true">×</b></button>
        </header>
        <div className="viewer-picture"
          onTouchStart={e => {
            touch.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
          }}
          onTouchEnd={e => {
            const start = touch.current;
            touch.current = null;
            if (!start || !e.changedTouches.length || window.visualViewport?.scale !== 1) return;
            const dx = e.changedTouches[0].clientX - start.x;
            const dy = e.changedTouches[0].clientY - start.y;
            if (Math.abs(dx) > Math.max(42, Math.abs(dy) * 1.5)) onStep(dx < 0 ? 1 : -1);
          }}>
          <button className="viewer-arrow viewer-arrow--previous" aria-label="上一张图片" disabled={images.length < 2} onClick={() => onStep(-1)}>←</button>
          <figure key={images[index]}><img src={images[index]} alt={`${title}画面 ${index + 1}`} /><figcaption aria-live="polite">{String(index + 1).padStart(2, '0')} <i>／</i> {String(images.length).padStart(2, '0')}</figcaption></figure>
          <button className="viewer-arrow viewer-arrow--next" aria-label="下一张图片" disabled={images.length < 2} onClick={() => onStep(1)}>→</button>
        </div>
        <footer className="viewer-footer"><span>移步之间，自有新景。</span><span><kbd>←</kbd><kbd>→</kbd> 切换 <i /> <kbd>Esc</kbd> 收卷</span><a href={images[index]} target="_blank" rel="noreferrer">查看原图 ↗</a></footer>
      </div>
    </div>, document.body,
  );
}

