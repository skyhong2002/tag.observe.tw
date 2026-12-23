// Images are rendered entirely in memory. The optimizer and the browser
// share this URL mapping. No publisher photo or remote request is needed.
import { createHash } from 'node:crypto';

const palettes = [
  ['#273b50', '#90aebc', '#dfb995', '#667783', '#b8c9ce'],
  ['#1c302f', '#45685a', '#b2b088', '#839781', '#b6cace'],
  ['#734637', '#d59d75', '#f3dab3', '#a56647', '#eac8ab'],
  ['#2b3245', '#515472', '#c58d83', '#71738a', '#a7b7ca'],
  ['#433733', '#716252', '#b2997e', '#a79483', '#ded9cd'],
  ['#405260', '#93b1bc', '#eed5af', '#6e8d9a', '#d4dfe4'],
];
const svg = (w, h, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 960 640" preserveAspectRatio="xMidYMid slice">${body}</svg>`;
export const placeholder = svg(
  960,
  640,
  '<rect width="960" height="640" fill="#d4d4d8"/><path fill="#a1a1aa" d="M402 354l49-71 37 42 24-28 48 57z"/>',
);
export function illustration(url) {
  const n = createHash('sha256').update(url).digest().readUInt32BE();
  if (n % 100 < 3) return null;
  if (n % 100 < 6) return placeholder;
  const i = n % 24;
  const [w, h] = [
    [960, 540],
    [800, 600],
    [720, 720],
    [600, 800],
  ][Math.floor(i / 6)];
  const [dark, mid, warm, shade, light] = palettes[i % 6];
  const lines = Array.from({ length: 9 }, (_, j) => {
    const x = ((j * 139 + i * 71) % 1150) - 170,
      y = ((i * 137 + j * 211) % 480) - 50;
    return `<rect x="${x}" y="${y}" width="${80 + (((i + j) * 59) % 220)}" height="710" fill="${[mid, warm, light, dark][(i + j) % 4]}" opacity=".${(j % 4) + 2}"/>`;
  }).join('');
  return svg(
    w,
    h,
    `<defs><linearGradient id="sky" x2="0.12" y2="1"><stop stop-color="${mid}"/><stop offset=".6" stop-color="${light}"/><stop offset="1" stop-color="${shade}"/></linearGradient><linearGradient id="land" x2=".75" y2="1"><stop stop-color="${shade}"/><stop offset="1" stop-color="${dark}"/></linearGradient></defs><rect width="960" height="640" fill="url(#sky)"/><circle cx="${310 + ((i * 91) % 350)}" cy="${130 + ((i * 27) % 210)}" r="${92 + i * 4}" fill="${warm}" opacity=".8"/><g transform="rotate(${((i * 17) % 55) - 27} 480 320)">${lines}</g><path d="M0 ${330 + ((i * 31) % 200)} Q410 ${(i * 103) % 650} 960 ${180 + ((i * 97) % 400)} V640H0Z" fill="url(#land)" opacity=".82"/><path d="M0 ${530 - i * 9} L960 ${160 + i * 19} V640H0Z" fill="${dark}" opacity=".49"/>`,
  );
}
export function fulfillImage(route, url) {
  const body = illustration(url.href);
  return body ? route.fulfill({ body, contentType: 'image/svg+xml' }) : route.abort('failed');
}
