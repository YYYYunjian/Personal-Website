import { InkWater, type InkFrame } from './InkWater';

let water: InkWater;
self.onmessage = ({ data }: MessageEvent<{ width: number; night: boolean } | InkFrame>) => {
  if ('width' in data) {
    water = new InkWater(data.width, data.night);
    self.postMessage('ready');
    return;
  }
  water.render(data);
  self.postMessage(data.image, { transfer: [data.image.data.buffer] });
};
