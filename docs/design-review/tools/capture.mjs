// One browser, isolated contexts and an independent request log per shot.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus, homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { audit } from './audit.mjs';

import { fulfillImage } from './images.mjs';
import { DATA_ORDER, SIZES, STATES } from './states.mjs';

const root = process.env.TAG_HC_ROOT ?? join(homedir(), '.cache/tag-hc3');

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? join(root, 'pw/node_modules/playwright/index.mjs'));
const tools = dirname(fileURLToPath(import.meta.url));
const FRONT = 'http://127.0.0.1:' + (process.env.FRONT_PORT ?? 18561);
const API = 'http://127.0.0.1:' + (process.env.API_PORT ?? 18560);
const T0 = Date.parse(process.env.SNAPSHOT_T0 ?? '2026-11-12T18:24:00Z');

const [mode, ...rest] = process.argv.slice(2);

const CORES = cpus().length;
const LOAD_STOP = Number(process.env.GATE_LOAD_STOP ?? (CORES >= 16 ? 12 : CORES));
const LOAD_OK = Number(process.env.GATE_LOAD_OK ?? (CORES >= 16 ? 10 : CORES * 0.75));
const load1 = () => Number(readFileSync('/proc/loadavg', 'utf8').split(' ')[0]);
async function hostCheck() {
  if (load1() <= LOAD_STOP) return;
  console.log(`[pause] load1 ${load1()} > ${LOAD_STOP}`);
  while (load1() > LOAD_OK) await new Promise((r) => setTimeout(r, 20000));
  console.log(`[resume] load1 ${load1()}`);
}

// Native controls (the date fields) print dates in the browser's own language, which is not the page's `locale`.
const browser = await chromium.launch({
  env: { ...process.env, LANG: 'zh_TW.UTF-8', LANGUAGE: 'zh_TW' },
  args: [
    '--lang=zh-TW',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
    '--disable-background-networking',
    '--no-proxy-server',
    '--disable-quic',
    '--disable-gpu',
    '--disable-dev-shm-usage',
  ],
});

async function newContext(size, { theme = 'light', locale = 'zh-TW' } = {}) {
  const context = await browser.newContext({
    viewport: { width: size.width, height: size.height },
    deviceScaleFactor: size.deviceScaleFactor,
    isMobile: !!size.isMobile,
    hasTouch: !!size.hasTouch,
    colorScheme: theme,
    locale,
    timezoneId: 'Asia/Taipei',
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
    extraHTTPHeaders: { DNT: '1' },
  });
  const localImage = (route, original) => route.fetch({ url: FRONT + original.pathname + original.search, maxRedirects: 0 });
  await context.route('**/*', async (route) => {
    const request = route.request();
    const url = request.url();
    if (/googletagmanager|google-analytics|doubleclick|analytics\.google/.test(url)) return route.abort();

    const target = new URL(url);
    const src = /^\/_next\/image\/?$/.test(target.pathname) ? target.searchParams.get('url') : null;
    if (target.origin === FRONT && src?.startsWith('/') && !src.startsWith('//')) return route.continue();
    const original = src && target.origin === FRONT ? new URL(src, FRONT) : target;
    if (original.origin === FRONT) return route.continue();
    if (request.resourceType() === 'image' || src) {
      if (original.hostname === 'tag.observe.tw' && /^\/(favicons|api\/v1)\//.test(original.pathname))
        return route.fulfill({ response: await localImage(route, original) });
      return fulfillImage(route, original);
    }
    return route.abort();
  });
  return context;
}

async function settle(page, maxHeight) {
  // A client-side redirect or router replace can swap the document mid-walk; wait and walk the new one.
  for (let attempt = 0; ; attempt++) {
    try {
      return await walk(page, maxHeight);
    } catch (error) {
      if (attempt >= 2 || !/context was destroyed|navigation/i.test(error.message)) throw error;
      await page.waitForLoadState('load', { timeout: 15000 }).catch(() => {});
      await page.waitForTimeout(800);
    }
  }
}

async function walk(page, maxHeight) {
  const height = Math.min(await page.evaluate(() => document.documentElement.scrollHeight), maxHeight + 900);
  for (let y = 0; y < height; y += 600) {
    await page.evaluate((top) => window.scrollTo(0, top), y);
    await page.waitForTimeout(45);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() =>
    Promise.all(
      [...document.images]
        .filter((img) => !img.complete && img.getBoundingClientRect().top < 3500)
        .map(
          (img) =>
            new Promise((done) => {
              img.onload = img.onerror = done;
              setTimeout(done, 600);
            }),
        ),
    ),
  );
  await page.waitForTimeout(180);
}

async function shoot(page, file, size, options = {}) {
  // Chromium now and then refuses a capture while a navigation is still pending (the loading states); retry once.
  try {
    return await shootOnce(page, file, size, options);
  } catch (error) {
    if (!/captureScreenshot|Unable to capture/i.test(error.message)) throw error;
    await page.waitForTimeout(1000);
    return shootOnce(page, file, size, options);
  }
}

async function shootOnce(page, file, size, { viewportOnly } = {}) {
  if (viewportOnly) return page.screenshot({ path: file });
  // The page is back at the top, where a table header sits in its own row.
  // Chromium resizes the page for a full-page shot and then draws this
  // scroll-driven header partly moved, which no reader ever sees.
  await page.addStyleTag({ content: '.table-head-follow { animation: none !important; }' });
  const full = await page.evaluate(() => document.documentElement.scrollHeight);
  const height = Math.max(size.height, Math.min(full, size.maxHeight));
  return page.screenshot({ path: file, fullPage: true, clip: { x: 0, y: 0, width: size.width, height } });
}

const fixture = (params) => fetch(`${API}/__fixture?${new URLSearchParams(params)}`).then((r) => r.json());

if (mode === 'site') {
  const [webDir, out, filter] = rest;
  mkdirSync(out, { recursive: true });
  if (!Number.isFinite(T0)) throw Error('SNAPSHOT_T0 is required');
  const states = STATES.filter((s) => !filter || new RegExp(filter).test(s.id));
  if (!states.length) throw Error('No matching state IDs');
  for (const data of DATA_ORDER) {
    const group = states.filter((s) => (s.data ?? 'normal') === data);
    if (!group.length) continue;
    // A fresh server and an empty fetch cache for every data mode.
    await fixture({ data: 'normal', session: 'out', scenario: '', writes: 'ok', history: 'on' });
    execFileSync(join(tools, 'web.sh'), ['start', webDir], { stdio: 'inherit' });
    await fixture({ data });
    for (const [sizeName, size] of Object.entries(SIZES)) {
      for (const state of group) {
        if ((state.mobileOnly && sizeName === 'desktop') || (state.og && sizeName === 'mobile')) continue;
        const file = `${out}/${state.id}_${state.og ? 'card' : sizeName}.png`;
        const report = file.replace(/\.png$/, '.json');
        if (!process.env.RESHOOT && existsSync(file) && existsSync(report)) continue;
        await hostCheck();
        await fetch(API + '/__fixture/reset');
        await fixture({
          data,
          scenario: state.id,
          session: state.session ?? 'out',
          writes: state.writes ?? 'ok',
          history: state.history ?? 'on',
        });
        const context = await newContext(size, { theme: state.theme ?? 'light' });
        await context.addInitScript((theme) => localStorage.setItem('theme', theme), state.theme ?? 'light');
        if (state.id === 'pwa-standalone')
          await context.addInitScript(() => {
            const native = window.matchMedia.bind(window);
            window.matchMedia = (q) => (q.includes('display-mode: standalone') ? native('all') : native(q));
          });
        const page = await context.newPage();
        await page.clock.setFixedTime(T0);
        const url = FRONT + state.path;
        const log = {
          id: state.id,
          size: state.og ? 'card' : sizeName,
          status: null,
          overflow: null,
          smallTargets: [],
          nonLoopback: [],
          consoleErrors: [],
          pageErrors: [],
          failed: [],
          actionErrors: [],
        };
        page.on('console', (msg) => {
          if (msg.type() === 'error') log.consoleErrors.push(msg.text());
        });
        page.on('pageerror', (e) => log.pageErrors.push(e.message));
        page.on('response', (res) => {
          if (res.request().isNavigationRequest()) log.status = res.status();
          res
            .serverAddr()
            .then((addr) => {
              if (addr && !['127.0.0.1', '::1'].includes(addr.ipAddress)) log.nonLoopback.push(addr.ipAddress);
            })
            .catch(() => {});
          if (res.status() >= 400) log.failed.push({ url: res.url(), status: res.status() });
        });
        page.on('requestfailed', (req) => {
          if (req.url().startsWith(FRONT) && req.failure()?.errorText !== 'net::ERR_ABORTED')
            log.failed.push({ url: req.url(), error: req.failure()?.errorText });
        });
        if (state.warm) {
          // The first request gets the stored page and starts its regeneration.
          // With the clock frozen the cache header stays STALE, so wait until
          // the page itself has settled.
          let before = '';
          for (let tries = 0; ; tries++) {
            const html = await (await fetch(url, { redirect: 'error' })).text();
            if (tries >= 6 && html === before) break;
            if (tries > 30) throw Error('The home page did not settle');
            before = html;
            await page.waitForTimeout(700);
          }
        }
        if (state.og) {
          const html = await (await fetch(url, { redirect: 'error' })).text();
          const path = html.match(/property="og:image" content="([^"]+)"/)?.[1];
          if (!path) throw Error('Missing og:image ' + state.id);
          // trailingSlash answers with a redirect; it may only lead back to this gateway.
          const response = await fetch(FRONT + new URL(path, FRONT).pathname);
          if (new URL(response.url).hostname !== '127.0.0.1') throw Error('Card left the host ' + response.url);
          log.status = response.status;
          if (!response.headers.get('content-type')?.includes('image/png')) throw Error('Invalid card ' + path);
          writeFileSync(file, Buffer.from(await response.arrayBuffer()));
        } else if (data === 'loading' || data === 'slow') {
          await page.goto(url, { waitUntil: 'commit', timeout: 30000 });
          // The ranking page times out earlier than the other streamed pages.
          await page.waitForTimeout(state.id === 'ranking-loading' ? 1200 : 3000);
        } else {
          await page.goto(url, { waitUntil: 'load', timeout: 45000 });
          await page.waitForTimeout(state.id === 'home-recovery' ? 25000 : 300);
          if (state.id === 'install-dialog')
            await page.evaluate(() => {
              window.__installPrompt = null;
            });
          if (!state.viewportOnly) await settle(page, size.maxHeight);
          for (const [kind, selector, value, only] of state.actions ?? []) {
            if (only && only !== sizeName) continue;
            try {
              const item = page.locator(selector).first();
              // `open`: a control only some checkouts show at this size.
              if (kind === 'open') {
                if (await item.isVisible()) await item.click({ timeout: 3500 });
              } else if (['hover', 'tap', 'click'].includes(kind)) await item[kind]({ timeout: 3500 });
              else if (kind === 'scroll')
                await item.evaluate((el, block) => el.scrollIntoView({ block }), value ?? 'start', { timeout: 3500 });
              else if (kind === 'fill' || kind === 'press') await item[kind](value, { timeout: 3500 });
              else throw Error('Unknown action ' + kind);
              await page.waitForTimeout(420);
            } catch (e) {
              log.actionErrors.push(e.message.split('\n')[0] + ' ' + selector);
            }
          }
        }
        if (!state.og) {
          // Replace personal examples embedded in the two forms in the baseline source.
          if (/^(journalist|admin-tags)/.test(state.id))
            await page.evaluate(() => {
              for (const el of document.querySelectorAll('input[placeholder^="例如 "]')) {
                if (location.pathname === '/journalist/') el.placeholder = '例如 虛星舟';
                else if (el.placeholder.startsWith('例如 台積電、')) el.placeholder = '例如 台積電、黃仁勳';
              }
            });
          await shoot(page, file, size, state);
        }
        if (!state.og)
          Object.assign(
            log,
            await page.evaluate(audit, { mobile: size.isMobile, height: state.viewportOnly ? size.height : size.maxHeight }),
          );
        const stats = await fetch(API + '/__fixture/stats').then((r) => r.json());
        log.fixtureErrors = stats.errors ?? [];
        log.missing = await fetch(API + '/__fixture/misses').then((r) => r.json());
        writeFileSync(report, JSON.stringify(log, null, 2));
        console.log(
          JSON.stringify({
            file,
            status: log.status,
            missing: log.missing,
            errors: [...log.pageErrors, ...log.actionErrors],
            load1: load1(),
          }),
        );
        await context.close();
      }
    }
  }
  await fixture({ data: 'normal', session: 'out', scenario: '', writes: 'ok', history: 'on' });
  const misses = await fetch(`${API}/__fixture/misses`).then((r) => r.json());
  if (misses.length) console.log('snapshot misses:', misses);
}
await browser.close();
