// Helps the hand model in a dark room. Making a dark picture brighter also makes its grain brighter,
// and that hides the hand. So the picture is first made smaller, which averages the grain away, and
// then brightened by adding it to itself. Plain canvas drawing only, so it also works in Safari.

export const DARK = 70; // mean brightness, 0 to 255, below which the picture is helped
const TARGET = 110;
const MAX_GAIN = 5;
const make = (w, h) => (typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }));

export function createLowLight() {
  let tiny = null;
  let small = null;
  return {
    /** source: a video or canvas, w × h. → { frame, light }: the picture to read, and its brightness. */
    help(source, w, h) {
      tiny ??= make(16, 12).getContext('2d', { willReadFrequently: true });
      tiny.drawImage(source, 0, 0, 16, 12);
      const px = tiny.getImageData(0, 0, 16, 12).data;
      let light = 0;
      for (let i = 0; i < px.length; i += 4) light += (px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11) / 192;
      if (light >= DARK) return { frame: source, light };
      const sw = 160;
      const sh = Math.round((sw * h) / w);
      if (!small || small.canvas.height !== sh) small = make(sw, sh).getContext('2d');
      small.imageSmoothingQuality = 'high';
      small.globalCompositeOperation = 'copy';
      small.globalAlpha = 1;
      small.drawImage(source, 0, 0, sw, sh);
      small.globalCompositeOperation = 'lighter';
      for (let more = Math.min(MAX_GAIN, TARGET / Math.max(light, 1)) - 1; more > 0; more -= 1) {
        small.globalAlpha = Math.min(1, more);
        small.drawImage(source, 0, 0, sw, sh);
      }
      return { frame: small.canvas, light };
    },
  };
}
