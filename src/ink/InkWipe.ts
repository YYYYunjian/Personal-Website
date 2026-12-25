// 先算出墨锋抵达每个像素的时刻。扩散时各层共用纤维和流向，避免每帧重采样造成闪烁。
function washNoise(width: number, height: number, seed: number) {
  const result = new Float32Array(width * height);
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296 - .5;
  const smooth = (v: number) => v*v*(3-2*v);
  for (const [size, gain] of [[91, .72], [37, .44], [14, .23], [6, .14], [2, .086]]) {
    const step = Math.ceil(width / size) + 1;
    const values = Float32Array.from({ length: step * (Math.ceil(height / size) + 1) }, random);
    // 同一列的插值系数不变，避免在每一行重复取模、计算缓动。
    const columns = Uint16Array.from({ length: width }, (_, x) => Math.floor(x / size));
    const blends = Float32Array.from({ length: width }, (_, x) => smooth((x / size) % 1));
    for (let y = 0; y < height; y++) {
      const row = Math.floor(y / size)*step, f = smooth((y / size) % 1);
      for (let x = 0; x < width; x++) {
        const i = row + columns[x], g = blends[x];
        const a = values[i]*(1-g) + values[i+1]*g;
        const b = values[i+step]*(1-g) + values[i+step+1]*g;
        result[y*width + x] += gain * (a + (b-a)*f);
      }
    }
  }
  return result;
}

export type Origin = { x: number; y: number };

export function inkWipe(canvas: HTMLCanvasElement, origin: Origin, seed: number) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const scale = Math.min(1, 830 / Math.max(innerWidth, innerHeight));
  const w = canvas.width = Math.max(1, Math.round(innerWidth*scale));
  const h = canvas.height = Math.max(1, Math.round(innerHeight*scale));
  const noise = washNoise(w,h,seed);
  const field = new Float32Array(w*h);
  const image = ctx.createImageData(w,h);
  const pixels = image.data;
  const [r, g, b] = getComputedStyle(canvas).getPropertyValue('--passage-base').trim().split(/\s+/).map(Number);
  const day = r > 128;
  let limit = 0;
  for (let i = 0; i < field.length; i++) {
    const dx = i%w - origin.x*w, dy = Math.floor(i/w) - origin.y*h;
    const n = noise[i], radius = Math.sqrt(dx*dx + dy*dy);
    const flow = Math.sin(dx*.015 + dy*.023 + n*4);
    const distance = radius + Math.min(130, radius*.82) * (n + .18*flow);
    field[i] = distance;
    limit = Math.max(limit,distance);
    // 进出两层沿用同一纸纹，在墨色铺满时无缝衔接。
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const grain = n*(day ? 11 : 15) + (seed/4294967296-.5)*6;
    pixels[i*4] = r + grain;
    pixels[i*4+1] = g + grain;
    pixels[i*4+2] = b + grain;
  }
  const paper = day ? pixels.slice() : null;
  let previousFront = -64;
  // 浓墨前方是一层更快的淡墨，墨锋之间留出断续的飞白。
  return (amount: number, clearing: boolean) => {
    const front = amount*(limit+115)-64;
    for (let i = 0; i < field.length; i++) {
      const d = front - field[i];
      let a = 255;
      if (d < -56) a = 0;
      else if (d < 12) {
        const haze = Math.max(0, 1+d/56);
        a = 82*haze + Math.max(0, Math.min(1, (d+7)/15))*173;
        if (d > -24 && d < -17 && noise[i] > -.11) a += 64;
      }
      // 白昼的青墨只随湿润的边缘游走，铺满后留下原纸色。
      if (paper && d >= -39 && field[i] > previousFront - 43) {
        const tint = Math.max(0, 1 - Math.abs(d-2)/41) * (1 + noise[i]*.8);
        pixels[i*4] = paper[i*4] - tint*78;
        pixels[i*4+1] = paper[i*4+1] - tint*54;
        pixels[i*4+2] = paper[i*4+2] - tint*48;
      }
      pixels[i*4+3] = clearing ? 255-a : a;
    }
    previousFront = front;
    ctx.putImageData(image,0,0);
  };
}
