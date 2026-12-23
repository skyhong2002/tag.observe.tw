// NODE_OPTIONS="--require .../fake-now.cjs" FAKE_NOW=2026-11-13T12:00:00+08:00
// Freeze the running server. Keep build-worker clocks advancing so build
// timeouts still work. This keeps the snapshot's relative times
// ("3 小時前"), freshness notes and ISR ages stay identical between captures
// taken days apart. Timers, performance.now() and explicit dates are untouched.
const target = Date.parse(process.env.FAKE_NOW ?? '');
if (Number.isFinite(target)) {
  const RealDate = Date;
  const offset = target - RealDate.now();
  const now = process.env.FREEZE_SERVER_TIME === '1' ? () => target : () => RealDate.now() + offset;
  const FakeDate = function (...args) {
    if (!new.target) return new RealDate(now()).toString();
    return args.length === 0 ? new RealDate(now()) : new RealDate(...args);
  };
  for (const key of Object.getOwnPropertyNames(RealDate)) {
    if (!['length', 'name', 'prototype'].includes(key))
      Object.defineProperty(FakeDate, key, Object.getOwnPropertyDescriptor(RealDate, key));
  }
  FakeDate.now = now;
  FakeDate.prototype = RealDate.prototype;
  globalThis.Date = FakeDate;
}

// Block Node HTTP clients (including undici and Next's image optimizer)
// before DNS or TCP. Unix sockets and local build workers remain available.
const net = require('node:net');
const originalConnect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function connect(...args) {
  const options = Array.isArray(args[0]) ? args[0][0] : args[0];
  const host = typeof options === 'object' ? options.host : typeof args[1] === 'string' ? args[1] : undefined;
  if (host && !['localhost', '127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(host)) {
    console.error('[network denied]', host);
    throw Error('Local captures only');
  }
  return originalConnect.apply(this, args);
};
