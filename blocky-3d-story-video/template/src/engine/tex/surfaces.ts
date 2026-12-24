import { noiseCanvas, toTexture } from "./textures";

// Neutral albedo maps multiply the authored colour. Create one cache per stage:
// releasing a stage disposes its maps, so never share these between stages.
export function surfaceMaps() {
  const options = {
    plaster: { dark: "#8c929c", light: "#ffffff", seed: 12, grain: .26, baseCells: 6 },
    denim: { dark: "#778499", light: "#fcffff", seed: 29, grain: .34, baseCells: 12 },
    asphalt: { dark: "#72778a", light: "#ffffff", seed: 37, grain: .5, baseCells: 9 },
  };
  const cache = new Map<string, ReturnType<typeof toTexture>>();
  return (kind: keyof typeof options, tiles = 1) => {
    const key = kind + tiles;
    let map = cache.get(key);
    if (!map) {
      const canvas = noiseCanvas({size: 256, ...options[kind]});
      if (kind === "denim") {
        const ctx = canvas.getContext("2d")!;
        ctx.strokeStyle = "rgba(255,255,255,0.23)";
        for (let x=-256; x<256; x+=4) {
          ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x+256,256); ctx.stroke();
        }
      }
      map = toTexture(canvas, [tiles, tiles]);
      cache.set(key, map);
    }
    return map;
  };
}
