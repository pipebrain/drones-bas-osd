// Package only generated distribution files; the stock source tree is read-only.
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
await mkdir('site', {recursive:true});
for (const path of ['index.html', 'overlay.mjs', 'display.mjs', 'preview.mjs', 'instruments.mjs', 'assets', 'osd', 'osd.bundle', 'drones-bas-osd.zip']) {
  await cp(path, 'site/' + path, {recursive:true});
}
await cp('dist/osd.zip', 'site/osd.zip');
await cp('stock/dist-stock', 'site/fly', {recursive:true, filter: path =>
  !path.endsWith('.map') && path !== 'stock/dist-stock/admin'
});
await cp('stock/LICENSE', 'site/fly/LICENSE');
await cp('stock/NOTICE', 'site/fly/NOTICE');
await cp('dist/drones-bas-osd/instruments.js', 'site/fly/instruments.js');
const file = 'site/fly/index.html';
const html = await readFile(file, 'utf8');
if (!html.includes('</body>')) throw new Error('Unexpected stock launch document');
await writeFile(file, html.replace('</body>', '<script defer src="./instruments.js"></script>\n</body>'));
