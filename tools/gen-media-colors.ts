// Rebuild with node tools/gen-media-colors.ts after updating the reviewed logos.
// Store only the swatches so charts don't need to download or sample images at runtime.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import icons from '../app/data/favicon-local.json' with { type: 'json' };
import overrides from '../app/data/media-color-overrides.json' with { type: 'json' };

function rgb(hex: string) {
  assert.match(hex, /^#[0-9a-f]{6}$/);
  return [...Buffer.from(hex.slice(1), 'hex')];
}

function luminance(rgb: number[]) {
  const [r, g, b] = rgb.map((c) => (c <= 10 ? c / 3294.6 : ((c / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(hex: string, background: string) {
  const a = luminance(rgb(hex));
  const b = luminance(rgb(background));
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

async function logoColor(id: string) {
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
  return best?.rgb.map((c) => c / best.weight);
}

function swatch(source: number[] | undefined) {
  if (!source) return ['#52525b', '#d4d4d8'];
  // Darken bright marks on white. On dark charts brighten the original hue
  // before adding white, so saturated blues and reds stay recognizable.
  let light = source;
  let dark = light;
  while (luminance(light) > 0.29) light = light.map((c) => c * 0.98);
  while (luminance(dark) < 0.28 && Math.max(...dark) > 0 && Math.max(...dark) < 249) dark = dark.map((c) => c * 1.02);
  while (luminance(dark) < 0.28) dark = dark.map((c) => c + (255 - c) * 0.02);
  return [light, dark].map((rgb) => '#' + Buffer.from(rgb.map(Math.round)).toString('hex'));
}

export async function mediaColors() {
  const colors: Record<string, string[]> = {};
  for (const id of Object.keys(icons)) colors[id] = swatch(await logoColor(id));
  for (const [id, choice] of Object.entries(overrides)) {
    assert(Object.hasOwn(icons, id) && icons[id as keyof typeof icons].revision === choice.revision, `Review the new logo for ${id}`);
    assert(choice.reason.trim(), `Missing color rationale for ${id}`);
    const pair = swatch(rgb(choice.color));
    if ('light' in choice) pair[0] = choice.light;
    colors[id] = pair;
  }
  for (const [id, [light, dark]] of Object.entries(colors)) {
    assert(contrast(light, '#ffffff') >= 3, `Low contrast on white for ${id}`);
    assert(contrast(dark, '#0a0a0a') >= 3, `Low contrast on dark for ${id}`);
  }
  return colors;
}

if (import.meta.main) {
  const rows = Object.entries(await mediaColors()).map(([id, [light, dark]]) => `  "${id}": ["${light}", "${dark}"]`);
  await writeFile('web/src/lib/media-colors.json', `{\n${rows.join(',\n')}\n}\n`);
}
