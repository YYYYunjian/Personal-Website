import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { Work } from './api';
import { FilmControls, timestamp } from './FilmControls';
import { editions } from './experience';
import { ImageViewer } from './ImageViewer';

const scenes: Record<string, string> = {
  hulingtang: '樱庭初雪', 'hulingtang-3': '暮色灯影', 'hulingtang-2': '正殿近景',
  'xueli-court': '云庭入口', 'xueli-2': '落樱剑阵', 'xueli-gear': '装备界面',
  huzhou: '太湖月影', 'huzhou-2': '水乡桥洞', 'huzhou-pagoda': '古塔晨光', 'huzhou-hats': '毕业时分',
  'taihedian-2': '金殿全景', taihedian: '檐下斗拱', 'taihedian-snow': '冬晨落雪',
  yunbinlu: '霜月双华', 'yunbinlu-wind': '风起 · 后冠', 'yunbinlu-jade': '青玉簪与步摇', 'yunbinlu-mobile': '掌中三式',
  'xuanlinghua-title': '山水卷首', 'xuanlinghua-catalog': '章节目录', 'xuanlinghua-reader': '月下夜读',
  snowfox: '角色全身', 'snowfox-face': '面部细节', 'snowfox-3': '衣饰纹样', 'snowfox-4': '角色三视图',
  detective: '案件地图', 'detective-3': '案卷线索', 'detective-4': '地图金色主题',
  siduchishui: '沙盘版 · 回师东渡', 'siduchishui-2': '沙盘版 · 战局', 'siduchishui-3': '沙盘版 · 全局复盘',
  pelican: '环岛骑行', 'pelican-2': '灯塔俯瞰', 'pelican-3': '月下海岸',
  'model-muse': '图鉴首页', 'model-muse-2': '角色档案', 'model-muse-4': '能力对照', 'model-muse-match': '搭子测试',
  'memory-mv': '共撑一把伞', 'memory-mv-rainbow': '彩虹重逢', 'memory-mv-3': '星河两岸',
  'enigma-archive': '档案开篇', 'enigma-circuit': '线路示意', 'enigma-3': '档案照片',
};
export const folio = (n: number) => String(n).padStart(2, '0');

export function WorkAlbum({ work }: { work: Work }) {
  const video = useRef<HTMLVideoElement>(null);
  const [current, setCurrent] = useState(0);
  const [viewer, setViewer] = useState(false);
  const closeViewer = useCallback(() => setViewer(false), []);
  const thumbs = useRef<HTMLDivElement>(null);
  const [duration, setDuration] = useState('');
  const [ratio, setRatio] = useState(16 / 9);
  const [started, setStarted] = useState<HTMLVideoElement | null>(null);
  const [failed, setFailed] = useState(false);
  const [unavailable, setUnavailable] = useState<string[]>([]);
  const version = editions[work.video];
  const poster = version?.poster || work.cover;
  const coverLoaded = (img: HTMLImageElement) => {
    if (!work.video && img.naturalHeight) setRatio(img.naturalWidth / img.naturalHeight);
  };
  const images = [...new Set([work.cover, ...work.gallery])].filter(src => src && !unavailable.includes(src));
  const labels = images.map((src, i) => scenes[src.replace(/^\/works\/(.+)\.jpg$/, '$1')] ?? '画面 ' + folio(i + 1));
  const offset = work.video ? 1 : 0;
  const items = work.video ? [poster, ...images] : images;
  const count = items.length;
  const index = Math.min(current, count - 1);
  const film = !!work.video && index === 0;
  const custom = started && version && !failed;
  const name = film ? version?.label ?? '作品影像' : labels[index - offset];
  const stepPhoto = useCallback((step: number) => {
    setCurrent(n => offset + (n - offset + step + images.length) % images.length);
  }, [images.length, offset]);
  useEffect(() => {
    const row = thumbs.current;
    const active = row?.querySelector<HTMLButtonElement>('[aria-current]');
    if (row && active && row.scrollWidth > row.clientWidth) {
      row.scrollLeft = active.offsetLeft - (row.clientWidth - active.offsetWidth) / 2;
    }
  }, [index]);
  const select = (n: number) => {
    if (n !== index) video.current?.pause();
    setCurrent((n + count) % count);
  };
  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLVideoElement || e.altKey || e.metaKey || e.ctrlKey || viewer) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      select(index + (e.key === 'ArrowRight' ? 1 : -1));
    }
  };
  const play = async () => {
    const clip = video.current!;
    const box = clip.getBoundingClientRect();
    const header = document.querySelector('.bar')?.getBoundingClientRect().bottom ?? 0;
    if (box.top < header || box.bottom + 42 > innerHeight) {
      const room = innerHeight - header - 42;
      window.scrollBy({ top: box.top - header - Math.max(0, (room - box.height) / 2), behavior: 'instant' });
    }
    try {
      await clip.play();
    } catch {
      if (clip.error) setFailed(true);
      else {
        clip.controls = true;
        setStarted(clip);
      }
    }
  };
  const omit = (src: string) => setUnavailable(prev => prev.includes(src) ? prev : [...prev, src]);
  if (!count) return <div className="album-empty">暂无可预览的画面</div>;

  return (
    <div className="album" role="region" aria-label="作品画册" onKeyDown={keys}>
      <div className="album-mount" data-player={film && custom || undefined}>
        <i className="mount-end" aria-hidden="true" />
        <div className="album-stage" style={{ aspectRatio: ratio }}>
          {work.video && (
            <div className="album-cinema" hidden={!film}>
              <video ref={video} src={work.video} poster={poster} playsInline preload="metadata"
                controls={!!started && !version} aria-label={work.title + ' · ' + (version?.label ?? '作品影像')}
                onLoadedMetadata={e => {
                  const clip = e.currentTarget;
                  if (clip.videoHeight) setRatio(clip.videoWidth / clip.videoHeight);
                  if (Number.isFinite(clip.duration)) setDuration(timestamp(clip.duration));
                }}
                onPlaying={e => {
                  if (film) setStarted(e.currentTarget);
                  else e.currentTarget.pause();
                }} onError={() => setFailed(true)}
                onClick={e => {
                  if (!custom || e.currentTarget.controls) return;
                  if (e.currentTarget.paused) void play();
                  else e.currentTarget.pause();
                }} />
              {custom && <FilmControls clip={started} />}
              {failed ? (
                <div className="film-error" role="alert">
                  <p>影片暂时无法播放</p>
                  <button onClick={() => { setFailed(false); setStarted(null); video.current?.load(); }}>重新载入</button>
                  {images.length > 0 && <button onClick={() => select(1)}>查看剧照</button>}
                </div>
              ) : !started && (
                <button className="album-play" aria-label={'播放' + work.title} onClick={play}>
                  <span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4 21 12 7 20Z" /></svg></span>
                  <b>播放{duration && <small>{duration}</small>}</b>
                </button>
              )}
            </div>
          )}
          {!film && (
            <button type="button" className="piece-cover"
              onClick={() => setViewer(true)} aria-label={'放大查看' + name}>
              <img key={items[index]} src={items[index]} alt={work.title + ' · ' + name}
                onLoad={e => { if (index === 0) coverLoaded(e.currentTarget); }} onError={() => omit(items[index])} />
              <span aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 9V3h6M15 3h6v6m0 6v6h-6M9 21H3v-6" /></svg></span>
            </button>
          )}
        </div>
        <i className="mount-end" aria-hidden="true" />
      </div>
      <div className="album-nav">
        <div className="album-thumbs" ref={thumbs}>
          {count > 1 && items.map((src, i) => {
            const clip = i < offset;
            const label = clip ? version?.label ?? '作品影像' : labels[i - offset];
            return <button key={(clip ? 'clip' : 'photo') + src} aria-current={i === index ? 'true' : undefined}
              aria-label={'切换到' + label} title={label} onClick={() => select(i)}>
              {clip ? (
                <span className="film-tab">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5 20 12 8 19Z" /></svg>
                  <small>{duration || '播放'}</small>
                </span>
              ) : <img src={src} alt="" onError={() => omit(src)} />}
            </button>;
          })}
        </div>
        <div className="album-caption" aria-live="polite" aria-atomic="true">
          <span>{film ? <>{version ? '无声影像' : name}<b>{duration && ' · ' + duration}</b></> : name}</span>
          {count > 1 && <small>{folio(index + 1)} <i>/</i> {folio(count)}</small>}
        </div>
        {count > 1 && <div className="album-arrows">
          {[-1, 1].map(d => <button key={d} aria-label={d === 1 ? '下一项' : '上一项'} onClick={() => select(index + d)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h18m-6-6 6 6-6 6" /></svg>
          </button>)}
        </div>}
      </div>
      {viewer && !film && <ImageViewer images={images} title={work.title} index={index - offset} onStep={stepPhoto} onClose={closeViewer} />}
    </div>
  );
}
