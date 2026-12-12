import { defaultSettings, validateSettings, sized } from './settings.mjs';
import { validateFont } from './fonts.mjs';

export const formats = {
  PAL:{columns:30,rows:16}, NTSC:{columns:30,rows:13}, HD:{columns:53,rows:20}
};
const resolved = format=>format==='AUTO'?'PAL':format;
export const grid = format=>formats[resolved(format)];
export const storageKey = 'drones-bas-osd.layout';
// The original four retain their saved positions. New installs offer all
// thirteen on profile 2. Upgrades leave the additional items switched off.
export const fields = [
  {id:'MAIN_BATT_VOLTAGE', index:1, label:'Battery voltage', width:6, x:1, y:1, original:true},
  {id:'ALTITUDE', index:15, label:'Altitude (relative)', width:7, x:1, y:4},
  {id:'CROSSHAIRS', index:2, label:'Crosshairs', width:3, x:13, y:7},
  {id:'DISARMED', index:29, label:'Disarmed', width:8, x:11, y:10},
  {id:'FLYMODE', index:7, label:'Flight mode', width:4, x:25, y:1, original:true},
  {id:'MAH_DRAWN', index:12, label:'mAh drawn', width:5, x:1, y:2},
  {id:'PITCH_ANGLE', index:26, label:'Pitch angle', width:6, x:1, y:8},
  {id:'ROLL_ANGLE', index:27, label:'Roll angle', width:7, x:22, y:8},
  {id:'GPS_SPEED', index:13, label:'Speed (3D)', width:5, x:24, y:4},
  {id:'THROTTLE_POSITION', index:9, label:'Throttle position', width:4, x:1, y:14, original:true},
  {id:'TIMER_1', index:5, timer:0, label:'Timer 1', width:6, x:23, y:14, original:true},
  {id:'TIMER_2', index:6, timer:1, label:'Timer 2', width:6, x:23, y:13},
  {id:'WARNINGS', index:21, label:'Warnings', width:11, x:9, y:11}
];
export const profiles = [1, 2, 3];

export function defaults() {
  const elements = {};
  for (const {id, x, y, original} of fields) {
    elements[id] = {x, y, visible: original ? [true,true,true] : [false,true,false]};
  }
  return {version: 4, font:'default', positions:{}, settings: defaultSettings(), format: 'PAL', activeProfile: 1, elements};
}

export function validateLayout(value) {
  const out = defaults();
  const version = value?.version;
  const expected = fields.filter(f=>version===1 ? f.original : version===2 ? f.id!=='WARNINGS' : true);
  if (![1,2,3,4].includes(version) || (version<4 ? value.format!=='PAL' :
      typeof value.format!=='string' || !Object.hasOwn(formats,resolved(value.format))) || !profiles.includes(value.activeProfile) ||
      !value.elements || Object.keys(value.elements).length !== expected.length) {
    throw new Error('Expected a version 1–4 OSD layout.');
  }
  if (version>=3) out.settings = validateSettings(value.settings);
  if (version===4) {
    out.format = value.format;
    out.font = validateFont(value.font);
    const positions=value.positions;
    if (!positions || typeof positions!=='object' || Array.isArray(positions)) throw new Error('Invalid grid positions.');
    for (const [format,saved] of Object.entries(positions)) {
      if (!Object.hasOwn(formats,format) || format===resolved(out.format)) throw new Error('Invalid saved grid.');
      const {columns,rows}=grid(format);
      const snapshot={};
      for (const {id,width} of fields) {
        const {x,y}=saved?.[id] ?? {};
        if (!Number.isInteger(x) || !Number.isInteger(y) || x<0 || x+width>columns || y<0 || y>=rows)
          throw new Error('Invalid saved position for '+id+'.');
        snapshot[id]={x,y};
      }
      out.positions[format]=snapshot;
    }
  }
  const {columns,rows}=grid(out.format);
  out.activeProfile = value.activeProfile;
  for (const field of fields) {
    const {id,label,width} = sized(field,out.settings);
    if (!expected.includes(field)) {
      out.elements[id].visible.fill(false);
      continue;
    }
    const {x, y, visible} = value.elements[id] ?? {};
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x + width > columns ||
        y < 0 || y >= rows || !Array.isArray(visible) || visible.length !== 3 ||
        !profiles.every(p => typeof visible[p-1] === 'boolean')) {
      throw new Error('Invalid position or visibility for ' + label + '.');
    }
    out.elements[id] = {x, y, visible: [...visible]};
  }
  return out;
}

export function loadLayout() {
  try {
    const raw = localStorage.getItem(storageKey);
    return {layout: raw === null ? defaults() : validateLayout(JSON.parse(raw))};
  } catch {
    return {layout: defaults(), warning: 'Could not load the saved layout. Using defaults.'};
  }
}

export function saveLayout(draft) {
  const layout = validateLayout(draft);
  try {
    localStorage.setItem(storageKey, JSON.stringify(layout));
  } catch {
    throw new Error('Browser storage unavailable. Export a copy before closing.');
  }
  return layout;
}

// Retain each grid's positions across edits. On first visit align items near
// the edges to those edges and keep central elements near the centre.
export function switchFormat(layout,format) {
  const from=resolved(layout.format), to=resolved(format);
  if (from===to) return {...layout,format};
  const next=structuredClone(layout);
  const old=grid(from), target=grid(to);
  const saved=next.positions[to];
  delete next.positions[to];
  next.positions[from]={};
  next.format=format;
  for (const base of fields) {
    const field=sized(base,layout.settings);
    const {id,width}=field;
    const {x,y}=layout.elements[id];
    next.positions[from][id]={x,y};
    const move=(pos,size,a,b)=>{
      const centre=pos+size/2;
      if (centre<a/3) return pos;
      if (centre>2*a/3) return b-a+pos;
      return Math.round(pos+(b-a)/2);
    };
    const point=saved?.[id] ?? {
      x:move(x,width,old.columns,target.columns),
      y:move(y,1,old.rows,target.rows)
    };
    Object.assign(next.elements[id],place(field,point.x,point.y,format));
  }
  return next;
}

// X bit 5 occupies bit 10, above the five Y bits.
export function positionWord({x, y, visible}) {
  return (x & 31) + ((x & 32) << 5) + y * 32 + visible.reduce((bits, show, i) => bits + (show ? 2048 << i : 0), 0);
}

export function place(field, x, y, format='PAL') {
  const {columns,rows}=grid(format);
  return {
    x: Math.min(columns - field.width, Math.max(0, Math.round(x))),
    y: Math.min(rows - 1, Math.max(0, Math.round(y)))
  };
}

export function intersects(a, b) {
  return a.y === b.y && a.x < b.x + b.width && b.x < a.x + a.width;
}

// Later items cover earlier ones when two instruments share cells.
const order = [1, 2, 5, 6, 7, 9, 12, 15, 21, 26, 27, 29, 13];
const paintOrder = order.map(index => fields.find(f => f.index === index));

export function visibleFields(layout, profile) {
  const flag = 2048 << (profile - 1);
  return paintOrder.filter(f => positionWord(layout.elements[f.id]) & flag)
    .map(f => ({...sized(f,layout.settings), ...layout.elements[f.id]}));
}
