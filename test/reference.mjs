// Run against trusted checkouts of the two pinned upstream sources. No upstream code is bundled.
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { transformSync } from 'esbuild';
import assert from 'node:assert/strict';
import { timerWord } from '../osd/settings.mjs';
import { grid,formats,fields, positionWord, place } from '../osd/layout.mjs';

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
const pack = section(src, 'position(displayItem: OsdDisplayItem)', '\n        },\n    };');
const clamp = section(preview, 'function clampStringPreviewPosition(', '\n}') + '\n}';
const {code} = transformSync(`
  const OSD_CONSTANTS = {VISIBLE: ${constants.match(/VISIBLE: (0x\w+)/)[1]}};
  const numberOfProfiles = {value:3}, displaySize = {x:30,y:16};
  export { displaySize };
  export const reference = { ${pack} };
  export ${clamp}
`, {loader: 'ts', format: 'esm'});
const {reference, displaySize, clampStringPreviewPosition} = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
let packedTimers=0;
for (let src=0;src<4;src++) for (let precision=0;precision<3;precision++) for (let alarm=0;alarm<256;alarm++) {
  const timer={src,precision,alarm};
  assert.equal(timerWord(timer),reference.timer(timer));
  packedTimers++;
}
assert.match(catalogue,/TIMER_TYPES = \["ON_TIME", "TOTAL_ARMED_TIME", "LAST_ARMED_TIME", "ON_ARM_TIME"\]/);
assert.match(constants,/UNIT_TYPES: \["IMPERIAL", "METRIC", "BRITISH"\]/);
console.log({packedTimers});
const names = section(catalogue, 'OSD.constants.DISPLAY_FIELDS = [\n        F.RSSI_VALUE,', '];').match(/F\.\w+/g);
const ids = section(header, '    OSD_RSSI_VALUE,', '    OSD_HOME_DIR,').match(/OSD_\w+/g);
for (const f of fields) {
  assert.equal(names[f.index], 'F.' + f.id);
  assert.equal(ids[f.index], 'OSD_' + ({TIMER_1:'ITEM_TIMER_1', TIMER_2:'ITEM_TIMER_2', THROTTLE_POSITION:'THROTTLE_POS'}[f.id] ?? f.id));
}

const dir = mkdtempSync(join(tmpdir(), 'layout-reference-'));
try {
  const macros = section(header, '#define OSD_PROFILE_BITS_POS', '#define OSD_SD_COLS');
  const c = `#include <stdio.h>
#define USE_OSD_PROFILES
#define OSD_PROFILE_COUNT 3
${macros}
int main(void) {
  for (int y=0; y<20; y++) for(int x=0; x<53; x++) for(int mask=0; mask<8; mask++) {
    int word=OSD_POS(x,y);
    for(int p=1;p<=3;p++) if (mask & (1<<(p-1))) word |= OSD_PROFILE_FLAG(p);
    printf("%d\\n",word);
  }
}`;
  const exe = join(dir,'reference');
  execFileSync('cc',['-x','c','-','-o',exe],{input:c});
  const words = execFileSync(exe,{encoding:'utf8'}).trim().split('\n').map(Number);
  let i=0, drags=0;
  for (const format of Object.keys(formats)) {
    const {columns,rows}=grid(format);
    displaySize.x=columns;
    displaySize.y=rows;
    for (let y=0; y<rows; y++) for(let x=0; x<columns; x++) {
      for(let mask=0; mask<8; mask++) {
        const visible = [1,2,4].map(bit => Boolean(bit & mask));
        const word = positionWord({x,y,visible});
        assert.equal(word, words[(y*53+x)*8+mask]);
        i++;
        assert.equal(word, reference.position({position:y*columns+x,isVisible:visible,variant:0}));
      }
      for(const field of fields) for(let offset=0; offset<field.width; offset++) {
        const cursor = place(field,x-offset,y,format);
        const pos = clampStringPreviewPosition({preview:'X'.repeat(field.width)},y*columns+x-offset,displaySize,y);
        assert.equal(cursor.x + cursor.y*columns,pos);
        drags++;
      }
    }
  }
  console.log({elementIds: fields.length, positionsAndMasks: i, dragPositions: drags});
} finally {
  rmSync(dir,{recursive:true,force:true});
}

// Compare the bytes actually sent to DisplayPort against compiled upstream
// formatters. Feed simulator snapshots to their sensor inputs. Never ship the C.
import { defaults } from '../osd/layout.mjs';
import { drawInstruments } from '../osd/instruments.mjs';
const elements = read(fw,'src/main/osd/osd_elements.c');
const osd = read(fw,'src/main/osd/osd.c');
const units = read(fw,'src/main/common/maths.h');
const extract = (signature, source = elements) => section(source,signature,'\n}')+'\n}';
const warnings=read(fw,'src/main/osd/osd_warnings.c');
assert.match(elements,/#define OSD_BLINK_FREQUENCY_HZ 2\b/);
const fixture = `
#include <stdint.h>
#include <stdbool.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include "drivers/osd_symbols.h"
${units.match(/^#define CM_S_TO_(?:KM_H|MPH)\(.*$/gm).join('\n')}
#define tfp_sprintf sprintf
#define USE_BARO
#define sensors(x) valid
#define ARMING_FLAG(x) armed
#define STATE(x) valid
#define osdConfig() (&config)
#define gpsConfig() (&config)
#define getEstimatedAltitudeCm() cm
#define getMAhDrawn() mah
#define osdGetCapacityAlarm() 2200
typedef int osdElementType_e, osd_timer_precision_e, osd_timer_source_e;
typedef uint64_t timeUs_t;
enum { UNIT_METRIC, UNIT_IMPERIAL, UNIT_BRITISH };
enum { OSD_ELEMENT_TYPE_1, OSD_ELEMENT_TYPE_2, OSD_ELEMENT_TYPE_3, OSD_ELEMENT_TYPE_4 };
enum { OSD_TIMER_PREC_SECOND, OSD_TIMER_PREC_HUNDREDTHS, OSD_TIMER_PREC_TENTHS };
enum { OSD_TIMER_SRC_ON, OSD_TIMER_SRC_TOTAL_ARMED, OSD_TIMER_SRC_LAST_ARMED,
       OSD_TIMER_SRC_ON_OR_ARMED, OSD_TIMER_SRC_LAUNCH_TIME };
enum { OSD_PITCH_ANGLE, OSD_ROLL_ANGLE, DISPLAYPORT_SEVERITY_CRITICAL };
typedef struct { int item, type, attr; char buff[48]; } osdElementParms_t;
static struct {int units, alt_alarm, gps_use_3d_speed; uint16_t timers[2];} config = {UNIT_METRIC,0,1};
static struct {int speed3d,groundSpeed;} gpsSol;
static struct {struct {int pitch, roll;} values;} attitude;
static int armed, cm, mah, valid;
${extract('int osdPrintFloat(char',osd)}
${extract('float osdGetMetersToSelectedUnit(')}
${extract('char osdGetMetersToSelectedUnitSymbol(')}
${extract('int32_t osdGetSpeedToSelectedUnit(')}
${extract('char osdGetSpeedToSelectedUnitSymbol(')}
${extract('static void osdFormatAltitudeString(')}
${extract('void osdFormatTime(')}
${extract('static char osdGetTimerSymbol(')}
${section(header,'#define OSD_TIMER(src,','\n\n').trim()}
typedef struct { timeUs_t armed_time; } statistic_t;
static statistic_t fakeStats;
static timeUs_t osdFlyTime,osdLaunchTime,onTime;
#define micros() onTime
#define osdGetStats() (&fakeStats)
${extract('static timeUs_t osdGetTimerValue(')}
${extract('void osdFormatTimer(')}
enum {BATTERY_OK, BATTERY_WARNING, BATTERY_CRITICAL, DISPLAYPORT_SEVERITY_WARNING};
#define osdWarnGetState(x) true
static void sampleWarnings(char *warningText,int batteryState,bool *blinking,int *displayAttr) {
${section(warnings,'    if (osdWarnGetState(OSD_WARNING_BATTERY_CRITICAL)','    if (osdWarnGetState(OSD_WARNING_LOAD)')}
${section(warnings,'    if (osdWarnGetState(OSD_WARNING_BATTERY_WARNING)','#ifdef USE_BATTERY_CONTINUE')}
}
${['Altitude','GpsSpeed','AngleRollPitch','Disarmed','MahDrawn','Crosshairs']
  .map(name=>extract('static void osdElement'+name+'(')).join('\n')}
static void emit(osdElementParms_t *el) {
  for (unsigned char *p=(unsigned char *)el->buff; *p; ++p) printf("%02x",*p);
  putchar('|');
  memset(el,0,sizeof *el);
}
int main(void) {
  int sec,src,precision,state,frac,mode;
  while(scanf("%d%d%d%d%d%d%d%d%d%d%d%d%d",&cm,&gpsSol.speed3d,&attitude.values.pitch,
     &attitude.values.roll,&mah,&sec,&armed,&valid,&src,&precision,&state,&frac,&mode)==13) {
    osdElementParms_t el = {0};
    config.units = mode==0 ? UNIT_IMPERIAL : mode==1 ? UNIT_METRIC : UNIT_BRITISH;
    osdElementAltitude(&el); emit(&el);
    osdElementGpsSpeed(&el); emit(&el);
    el.item=OSD_PITCH_ANGLE; osdElementAngleRollPitch(&el); emit(&el);
    el.item=OSD_ROLL_ANGLE; osdElementAngleRollPitch(&el); emit(&el);
    osdElementDisarmed(&el); emit(&el);
    osdElementMahDrawn(&el); emit(&el);
    osdElementCrosshairs(&el); emit(&el);
    config.timers[1]=OSD_TIMER(src,precision,10);
    osdFlyTime=sec*1000000ULL+frac;
    fakeStats.armed_time=osdFlyTime/2;
    onTime=osdFlyTime+12000000;
    osdFormatTimer(el.buff,true,true,1); emit(&el);
    bool blink=false;
    sampleWarnings(el.buff,state,&blink,&el.attr);
    if (!!el.buff[0]!=blink) return 1;
    emit(&el);
    putchar('\\n');
  }
}`;
assert.match(osd,/OSD_TIMER\(OSD_TIMER_SRC_TOTAL_ARMED, OSD_TIMER_PREC_SECOND,/);
const temp = mkdtempSync(join(tmpdir(),'glyph-check-'));
try {
  const program = join(temp,'glyphs');
  execFileSync('cc',['-I',join(fw,'src/main'),'-x','c','-','-o',program,'-lm'],{input:fixture});
  const samples = [0,1,2].flatMap(mode=>Array.from({length:257},(_,i)=>[
    i === 0 ? 0 : (i-125)*35, i*31, (i*13)%1801-900, (i*23)%3601-1800,
    i*23, i*29, Math.floor(i/12)%2, Number(i!==256),i%4,Math.floor(i/4)%3,i%3,i*3800,mode
  ]));
  const expected = execFileSync(program,[],{
    input:samples.map(s=>s.join(' ')).join('\n'),encoding:'utf8'
  }).trim().split('\n');
  const layout = defaults();
  layout.activeProfile=2;
  // Explicit state fixtures only. The simulator adapter never infers voltage warnings.
  layout.settings.warnings.low=layout.settings.warnings.critical=true;
  const instruments = ['ALTITUDE','GPS_SPEED','PITCH_ANGLE','ROLL_ANGLE','DISARMED',
    'MAH_DRAWN','CROSSHAIRS','TIMER_2','WARNINGS'];
  for (const [i,[cm,speed,pitch,roll,usedMah,sec,armed,valid,src,precision,state,frac,mode]] of samples.entries()) {
    const armedTimeS=sec+frac/1e6;
    layout.settings.units=mode;
    layout.settings.timers[1]={src,precision,alarm:10};
    layout.elements.TIMER_2.x=21;
    const rows = {};
    drawInstruments({accept(bytes) {
      if (bytes[0]===3) rows[[bytes[2],bytes[1]]] = Buffer.from(bytes.slice(4)).toString('hex');
    }}, {volts:12.6,mode:'ANGLE',timeS:armedTimeS+12,throttlePct:0,usedMah,armedTimeS,armed:!!armed,
      lastArmedTimeS:armedTimeS/2,batteryState:['ok','low','critical'][state],
      speedMps:valid ? speed/100 : undefined, altitudeM:valid ? cm/100 : undefined,
      pitchDeg:pitch/10,rollDeg:roll/10},layout);
    const actual = instruments.map(id=>{
      const {x,y} = layout.elements[id];
      return rows[[x,y]] ?? '';
    });
    assert.equal(actual.join('|')+'|',expected[i],'Glyph mismatch in sample '+i);
  }
  console.log({matches:samples.length*instruments.length, instruments});
} finally { rmSync(temp,{recursive:true,force:true}); }

// Run the original Configurator parser and bitmap renderer without a device.
import { fontNames, fontText, decodeFont } from '../osd/fonts.mjs';
const original=read(app,'src/js/utils/osdFont.ts');
const config=section(catalogue,'const VIDEO_DEFAULTS =','\n};')+'\n};';
const moduleText=section(original,'const FORMATS =','export { FONT, SYM }');
const ts=transformSync(moduleText+config+'\nexport { FONT, VIDEO_DEFAULTS };',{loader:'ts',format:'esm'});
const {FONT,VIDEO_DEFAULTS}=await import('data:text/javascript;base64,'+Buffer.from(ts.code).toString('base64'));
for (const [name,{columns,rows}] of Object.entries(formats)) {
  assert.equal(columns,VIDEO_DEFAULTS.COLS[name]);
  assert.equal(rows,VIDEO_DEFAULTS.ROWS[name]);
}
assert.match(src,/videoType === "AUTO"\)\s*\{\s*videoType = "PAL"/);
assert.deepEqual(grid('AUTO'),grid('PAL'));
assert.deepEqual(Object.keys(fontNames),[...constants.matchAll(/file: "(\w+)", name: "osdSetupFontType/g)].map(m=>m[1]));
FONT.initData();
let glyphs=0, pixels=0;
for (const name of Object.keys(fontNames)) {
  const text=read(app,'resources/osd/2/'+name+'.mcm');
  assert.equal(fontText(name),text.trim().replaceAll('\r',''));
  FONT.parseMCMFontFile(text);
  const {tiles}=decodeFont(name);
  for (const [n,{w,h,colors}] of tiles.entries()) {
    const svg=FONT.draw(n);
    assert.ok(svg.includes("width='"+w+"' height='"+h+"'"));
    const expected=new Uint8Array(w*h);
    for (const [,x,y,color] of svg.matchAll(/<rect x='(\d+)' y='(\d+)' width='1' height='1' fill='(black|white)'/g)) {
      if (+x<w && +y<h) expected[+x+y*w]=color==='white'?2:1;
    }
    assert.deepEqual(colors,expected,name+' glyph '+n);
    pixels+=colors.length;
    glyphs++;
  }
}
console.log({formats:Object.keys(formats),fonts:Object.keys(fontNames).length,glyphs,pixels});
