import { afterEach, expect, it, vi } from 'vitest';
import { taipeiDayLabel, taipeiTime } from '../src/lib/taipei-time.ts';

afterEach(() => {
  vi.useRealTimers();
});

it('uses the Taipei calendar at midnight and keeps the year on older articles', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-31T16:00:00Z'));
  expect(taipeiTime('2026-12-31T15:59:59Z')).toBe('2026/12/31 23:59');
  expect(taipeiTime('2026-12-31T16:00:00Z')).toBe('01/01 00:00');
  expect(taipeiTime('2026-12-31T16:00:00Z', true)).toBe('2027/01/01 00:00');
  expect(taipeiDayLabel('2026-12-31T16:00:00Z')).toBe('2027/01/01');
  expect(taipeiTime('')).toBe('—');
});
