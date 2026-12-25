// 首屏绘制前定下昼夜，避免闪白。
try {
  if (localStorage.getItem('yunjian-theme') === 'night') document.documentElement.dataset.theme = 'night';
} catch {}
