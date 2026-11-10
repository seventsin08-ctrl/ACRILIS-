/**
 * Renders the ACRILIS logo (a dark rounded tile holding a lined sheet of paper with a
 * curled corner) into every icon/splash PNG Expo needs. Uses the Playwright Chromium
 * already available in CI/dev containers.
 *
 * Run: node scripts/generate-icons.js
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ASSETS = path.join(__dirname, '..', 'assets');

// The mark, drawn on a 1024 canvas. `tile` toggles the dark rounded background.
function mark({ tile = true, bg = 'none', scale = 1 } = {}) {
  const s = scale;
  const lines = [0, 1, 2, 3, 4]
    .map((i) => `<line x1="${430 * s}" y1="${(300 + i * 92) * s}" x2="${880 * s}" y2="${(160 + i * 92) * s}" stroke="#C9CCD1" stroke-width="${10 * s}" stroke-linecap="round"/>`)
    .join('');
  return `
<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>
    <linearGradient id="tile" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#2B2B2E"/><stop offset="1" stop-color="#121214"/>
    </linearGradient>
    <linearGradient id="paper" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#F4F5F7"/><stop offset="1" stop-color="#D9DBDF"/>
    </linearGradient>
    <linearGradient id="curl" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#FFFFFF"/><stop offset="0.6" stop-color="#E4E6EA"/><stop offset="1" stop-color="#B9BCC2"/>
    </linearGradient>
    <filter id="sh" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="${14 * s}" stdDeviation="${18 * s}" flood-color="#000" flood-opacity="0.45"/>
    </filter>
    <clipPath id="clip"><rect x="${112 * s}" y="${112 * s}" width="${800 * s}" height="${800 * s}" rx="${190 * s}"/></clipPath>
  </defs>
  ${bg !== 'none' ? `<rect width="1024" height="1024" fill="${bg}"/>` : ''}
  <g transform="translate(${(1024 - 1024 * s) / 2} ${(1024 - 1024 * s) / 2})">
    ${tile ? `<rect x="${112 * s}" y="${112 * s}" width="${800 * s}" height="${800 * s}" rx="${190 * s}" fill="url(#tile)"/>` : ''}
    <g clip-path="url(#clip)">
      <!-- second darker sheet edge for depth -->
      <path d="M${300 * s} ${112 * s} H${912 * s} V${700 * s} Q${912 * s} ${760 * s} ${852 * s} ${760 * s} H${420 * s} Q${300 * s} ${760 * s} ${300 * s} ${640 * s} Z" fill="#3A3A3E"/>
      <!-- paper -->
      <path filter="url(#sh)" d="M${360 * s} ${112 * s} H${912 * s} V${640 * s} Q${912 * s} ${690 * s} ${862 * s} ${690 * s} H${470 * s} Q${360 * s} ${690 * s} ${360 * s} ${580 * s} Z" fill="url(#paper)"/>
      ${lines.replace(/<line /g, '<line clip-path="url(#paperClip)" ')}
      <clipPath id="paperClip"><path d="M${360 * s} ${112 * s} H${912 * s} V${640 * s} Q${912 * s} ${690 * s} ${862 * s} ${690 * s} H${470 * s} Q${360 * s} ${690 * s} ${360 * s} ${580 * s} Z"/></clipPath>
      <!-- peeled corner: the sheet's lower-left corner lifts to reveal the layer beneath -->
      <path d="M${360 * s} ${520 * s} V${690 * s} H${560 * s} Q${470 * s} ${620 * s} ${360 * s} ${520 * s} Z" fill="#3A3A3E"/>
      <path d="M${360 * s} ${520 * s} Q${520 * s} ${480 * s} ${560 * s} ${690 * s} Q${480 * s} ${590 * s} ${360 * s} ${520 * s} Z" fill="url(#curl)" filter="url(#sh)"/>
    </g>
  </g>
</svg>`;
}

async function shot(page, svg, file, size) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('width="1024" height="1024"', `width="${size}" height="${size}"`)}</body></html>`);
  await page.screenshot({ path: path.join(ASSETS, file), omitBackground: true });
  console.log('wrote', file);
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  fs.mkdirSync(path.join(ASSETS, 'brand'), { recursive: true });
  fs.writeFileSync(path.join(ASSETS, 'brand', 'logo.svg'), mark());
  // iOS / store icon must be opaque: tile fills the canvas on white.
  await shot(page, mark({ bg: '#F2F2F4', scale: 1.16 }), 'icon.png', 1024);
  await shot(page, mark({ scale: 0.82 }), 'android-icon-foreground.png', 1024);
  await shot(page, `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><rect width="1024" height="1024" fill="#F2F2F4"/></svg>`, 'android-icon-background.png', 1024);
  await shot(page, mark({ scale: 0.82 }).replace(/url\(#(tile|paper|curl)\)/g, '#000').replace(/#3A3A3E|#C9CCD1/g, '#000'), 'android-icon-monochrome.png', 1024);
  await shot(page, mark(), 'splash-icon.png', 1024);
  await shot(page, mark({ bg: '#F2F2F4', scale: 1.16 }), 'favicon.png', 96);
  await browser.close();
})();
