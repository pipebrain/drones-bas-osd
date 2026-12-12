// Run against trusted checkouts of the two pinned upstream sources. No upstream code is bundled.
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { transformSync } from 'esbuild';
import assert from 'node:assert/strict';
import { fields, positionWord, place } from '../osd/layout.mjs';

const [app, fw] = process.argv.slice(2);
const read = (dir, path) => readFileSync(join(dir, path), 'utf8');
function section(source, start, end) {
  const i = source.indexOf(start), j = source.indexOf(end, i + start.length);
  assert.ok(i >= 0 && j > i, 'Check pinned source near ' + start);
  return source.slice(i, j);
}
const src = read(app, 'src/stores/osd.ts');
const preview = read(app, 'src/composables/useOsdPreview.ts');
const constants = read(app, 'src/components/tabs/osd/osd_constants.ts');
const catalogue = read(app, 'src/components/tabs/osd/osd.ts');
const header = read(fw, 'src/main/osd/osd.h');
const pack = section(src, 'position(displayItem: OsdDisplayItem)', 'timer(timer: OsdTimer)');
const clamp = section(preview, 'function clampStringPreviewPosition(', '\n}') + '\n}';
const {code} = transformSync(`
  const OSD_CONSTANTS = {VISIBLE: ${constants.match(/VISIBLE: (0x\w+)/)[1]}};
  const numberOfProfiles = {value:3}, displaySize = {x:30,y:16};
  export const reference = { ${pack} };
  export ${clamp}
`, {loader: 'ts', format: 'esm'});
const {reference, clampStringPreviewPosition} = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
const names = section(catalogue, 'OSD.constants.DISPLAY_FIELDS = [\n        F.RSSI_VALUE,', '];').match(/F\.\w+/g);
const ids = section(header, '    OSD_RSSI_VALUE,', '    OSD_VTX_CHANNEL,').match(/OSD_\w+/g);
for (const f of fields) {
  assert.equal(names[f.index], 'F.' + f.id);
  assert.equal(ids[f.index], 'OSD_' + ({TIMER_1:'ITEM_TIMER_1', THROTTLE_POSITION:'THROTTLE_POS'}[f.id] ?? f.id));
}

const dir = mkdtempSync(join(tmpdir(), 'layout-reference-'));
try {
  const macros = section(header, '#define OSD_PROFILE_BITS_POS', '#define OSD_SD_COLS');
  const c = `#include <stdio.h>
#define USE_OSD_PROFILES
#define OSD_PROFILE_COUNT 3
${macros}
int main(void) {
  for (int y=0; y<16; y++) for(int x=0; x<30; x++) for(int mask=0; mask<8; mask++) {
    int word=OSD_POS(x,y);
    for(int p=1;p<=3;p++) if (mask & (1<<(p-1))) word |= OSD_PROFILE_FLAG(p);
    printf("%d\\n",word);
  }
}`;
  const exe = join(dir,'reference');
  execFileSync('cc',['-x','c','-','-o',exe],{input:c});
  const words = execFileSync(exe,{encoding:'utf8'}).trim().split('\n').map(Number);
  let i=0, drags=0;
  for (let y=0; y<16; y++) for(let x=0; x<30; x++) {
    for(let mask=0; mask<8; mask++) {
      const visible = [1,2,4].map(bit => Boolean(bit & mask));
      const word = positionWord({x,y,visible});
      assert.equal(word, words[i++]);
      assert.equal(word, reference.position({position:y*30+x,isVisible:visible,variant:0}));
    }
    for(const field of fields) for(let offset=0; offset<field.width; offset++) {
      const cursor = place(field,x-offset,y);
      const pos = clampStringPreviewPosition({preview:'X'.repeat(field.width)},y*30+x-offset,{x:30,y:16},y);
      assert.equal(cursor.x + cursor.y*30,pos);
      drags++;
    }
  }
  console.log({elementIds: fields.length, positionsAndMasks: i, dragPositions: drags});
} finally {
  rmSync(dir,{recursive:true,force:true});
}
