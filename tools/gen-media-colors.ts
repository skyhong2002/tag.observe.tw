// Rebuild with node tools/gen-media-colors.ts after updating the reviewed logos.
// Store only the swatches so charts don't need to download or sample images at runtime.
import { writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import icons from '../app/data/favicon-local.json' with { type: 'json' };

function luminance(rgb: number[]) {
  const [r, g, b] = rgb.map((c) => (c <= 10 ? c / 3294.6 : ((c / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

async function swatch(id: string) {
  const pixels = await sharp(`web/public/favicons/${id}.png`).ensureAlpha().raw().toBuffer();
  // Group near-identical pixels and prefer colored ink over white/black backgrounds.
  const bins = new Map<number, { weight: number; rgb: number[] }>();
  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i],
      g = pixels[i + 1],
      b = pixels[i + 2];
    const chroma = Math.max(r, g, b) - Math.min(r, g, b);
    if (pixels[i + 3] < 128 || chroma < 32) continue;
    const key = (r >> 5) * 64 + (g >> 5) * 8 + (b >> 5);
    const bin = bins.get(key) ?? { weight: 0, rgb: [0, 0, 0] };
    bin.weight += chroma;
    for (let c = 0; c < 3; c++) bin.rgb[c] += pixels[i + c] * chroma;
    bins.set(key, bin);
  }
  const best = [...bins.values()].sort((a, b) => b.weight - a.weight)[0];
  if (!best) return ['#52525b', '#d4d4d8'];
  // Darken bright marks on white. On dark charts brighten the original hue
  // before adding white, so saturated blues and reds stay recognizable.
  let light = best.rgb.map((c) => c / best.weight);
  let dark = light;
  while (luminance(light) > 0.29) light = light.map((c) => c * 0.98);
  while (luminance(dark) < 0.28 && Math.max(...dark) < 249) dark = dark.map((c) => c * 1.02);
  while (luminance(dark) < 0.28) dark = dark.map((c) => c + (255 - c) * 0.02);
  return [light, dark].map((rgb) => '#' + Buffer.from(rgb.map(Math.round)).toString('hex'));
}

const colors: Record<string, string[]> = {};
for (const id of Object.keys(icons)) colors[id] = await swatch(id);
// The pale gold disc dominates the pixels, but its orange accent reads better on white.
colors.udn[0] = '#dc7200';
const rows = Object.entries(colors).map(([id, [light, dark]]) => `  "${id}": ["${light}", "${dark}"]`);
await writeFile('web/src/lib/media-colors.json', `{\n${rows.join(',\n')}\n}\n`);
