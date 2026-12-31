import { describe, expect, it } from 'vitest';
import { contrast, mediaColors } from '../../tools/gen-media-colors.ts';
import colors from '../../web/src/lib/media-colors.json' with { type: 'json' };
import icons from '../data/favicon-local.json' with { type: 'json' };

describe('media brand colors', () => {
  it('rebuilds the checked-in chart colors from all current logos and reviewed choices', async () => {
    expect(Object.keys(colors).sort()).toEqual(Object.keys(icons).sort());
    expect(await mediaColors()).toEqual(colors);
  });

  it('uses the WCAG contrast ratio in either direction', () => {
    expect(contrast('#ffffff', '#000000')).toBe(21);
    expect(contrast('#000000', '#ffffff')).toBe(21);
    expect(contrast('#0a0a0a', '#0a0a0a')).toBe(1);
    expect(contrast('#ff0000', '#ffffff')).toBeCloseTo(4, 2);
  });
});
