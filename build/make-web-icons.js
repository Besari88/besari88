// Krijon ikonat PNG për celularin (public/icons) nga build/icon.svg.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
(async () => {
  const svg = fs.readFileSync(path.join(__dirname, 'icon.svg'), 'utf8');
  const out = path.join(__dirname, '..', 'public', 'icons');
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch();
  const render = async (size, file, maskable) => {
    const p = await b.newPage({ viewport: { width: size, height: size } });
    // "maskable": sfond i plotë + ikonë më e vogël brenda zonës së sigurt.
    const body = maskable
      ? `<div style="width:${size}px;height:${size}px;background:linear-gradient(135deg,#5b9bff,#2f5fe0);display:grid;place-items:center">${svg.replace('<svg ', `<svg width="${size * 0.8}" height="${size * 0.8}" `)}</div>`
      : svg.replace('<svg ', `<svg width="${size}" height="${size}" `);
    await p.setContent(`<html><body style="margin:0;background:transparent">${body}</body></html>`);
    fs.writeFileSync(path.join(out, file), await p.screenshot({ omitBackground: !maskable }));
  };
  await render(192, 'icon-192.png');
  await render(512, 'icon-512.png');
  await render(512, 'icon-maskable-512.png', true);
  await render(180, 'apple-touch-icon.png', true);
  await b.close();
  console.log('ikonat gati');
})();
