import type { Work } from './api';

// 版本说明绑定到具体文件。后台替换影片后不会误用旧片的时长或版本。
export const editions: Record<string, { label: string; poster?: string; note: string }> = {
  '/works/huzhou-edition.mp4': { label: '舒缓版', note: '38 秒全片，随金线看一枚校徽成形。' },
  '/works/memory-mv-edition.mp4': { label: '动画全片', note: '完整收录五十六幕动画，保留画面中的歌词。' },
  '/works/enigma-edition.mp4': { label: '英文字幕版', note: '保留全片画面和英文字幕，此版本无旁白。' },
  '/works/siduchishui-edition.mp4': { label: '一分钟简版', poster: '/works/siduchishui-title.jpg', note: '本站播放一分钟简版，剧照选自 140 秒地形沙盘版。' },
  '/works/snowfox-edition.mp4': { label: '动态演示', poster: '/works/snowfox-tail.jpg', note: '正反两面同步展示发丝、衣袂与狐尾的动态。' },
  '/works/xueli-edition.mp4': { label: '游戏实录', note: '实机录制的剑招与技能演示，暂未开放在线试玩。' },
};

export function experienceFor(work: Work) {
  if (work.demoUrl) {
    const external = /^https?:\/\//i.test(work.demoUrl);
    return { label: external ? '独立站 · 可交互' : '本站可交互体验', detail: '在新标签页中打开作品。', kind: 'ready' };
  }
  if (work.slug === 'detective') return { label: '离线可玩 · 独立项目', detail: '单机版可本地运行，账号与云存档需服务端。', kind: 'local' };
  if (work.slug === 'model-muse' || work.slug === 'xuanlinghua') return { label: '需独立后端服务', detail: '完整互动需 Node.js 与 SQLite，当前未部署在本站。', kind: 'server' };
  if (work.video) {
    const version = editions[work.video];
    return { label: version?.label ?? '本站可看影像', detail: version?.note ?? '可在画框中播放，支持全屏观看。', kind: 'film' };
  }
  return { label: '作品档案', detail: '当前没有接入在线体验入口。', kind: 'record' };
}
