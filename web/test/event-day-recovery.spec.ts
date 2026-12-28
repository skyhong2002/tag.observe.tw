import { load } from 'cheerio';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import EventDayView from '../src/components/EventDayView';

// Render the real empty panel and inspect the destinations passed to Next's Link.
vi.mock('next/link', () => ({ default: 'a' }));
vi.mock('@/components/EmptyState', () => import('../src/components/EmptyState'));
vi.mock('@/lib/action-styles', () => import('../src/lib/action-styles'));
vi.mock('@/lib/taipei-time', () => import('../src/lib/taipei-time'));
vi.mock('@/lib/pages', () => import('../src/lib/pages'));
vi.mock('@/lib/keyword-flow.mts', () => import('../src/lib/keyword-flow.mts'));
vi.mock('@/lib/event-presentation.mts', () => import('../src/lib/event-presentation.mts'));
vi.mock('@/components/CampBar', () => ({}));
vi.mock('@/components/EventCard', () => ({}));
vi.mock('@/components/MediaSidebar', () => ({}));
vi.mock('@/components/KeywordFlow', () => ({ default: () => null, KeywordFlowLegend: () => null }));
vi.mock('@/components/EventDayNav', () => ({ default: () => null }));
vi.mock('@/components/EventOverview', () => ({ ViewSwitch: () => null }));
vi.mock('@/components/MethodLink', () => ({ default: () => null }));

function actions(day: string, days: string[]) {
  const data = { day, days, threads: [] };
  const $ = load(renderToStaticMarkup(createElement(EventDayView, { data, media: {}, today: false })));
  return $('.task-panel a');
}

it('returns to the archive from before its first day and prefers an earlier snapshot across a gap', () => {
  const days = ['2026-12-20', '2026-12-22', '2026-12-27'];
  expect(actions('2026-12-19', days).first().attr('href')).toBe('/event/?day=2026-12-20');
  expect(actions('2026-12-20', days).first().attr('href')).toBe('/event/?day=2026-12-22');
  const gap = actions('2026-12-26', days).first();
  expect(gap.attr('href')).toBe('/event/?day=2026-12-22');
  expect(gap.text()).not.toContain('前一天');
});

it('offers only the ranking when no other day has snapshots', () => {
  for (const days of [[], ['2026-12-20']]) {
    const links = actions('2026-12-20', days);
    expect(links).toHaveLength(1);
    expect(links.attr('href')).toBe('/ranking/');
  }
});
