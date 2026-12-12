// PAL grid. One position per item, three independent visibility flags.
export const columns = 30, rows = 16;
export const storageKey = 'drones-bas-osd.layout';
export const fields = [
  {id: 'MAIN_BATT_VOLTAGE', index: 1, label: 'Battery voltage', width: 6, x: 1, y: 1},
  {id: 'FLYMODE', index: 7, label: 'Flight mode', width: 4, x: 25, y: 1},
  {id: 'THROTTLE_POSITION', index: 9, label: 'Throttle position', width: 4, x: 1, y: 14},
  {id: 'TIMER_1', index: 5, label: 'Timer 1', width: 6, x: 23, y: 14}
];
export const profiles = [1, 2, 3];

export function defaults() {
  const elements = {};
  for (const {id, x, y} of fields) elements[id] = {x, y, visible: [true, true, true]};
  return {version: 1, format: 'PAL', activeProfile: 1, elements};
}

export function validateLayout(value) {
  const out = defaults();
  if (value?.version !== 1 || value.format !== 'PAL' || !profiles.includes(value.activeProfile) ||
      !value.elements || Object.keys(value.elements).length !== fields.length) {
    throw new Error('Expected a version 1 PAL layout with four elements.');
  }
  out.activeProfile = value.activeProfile;
  for (const {id, label, width} of fields) {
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

// Betaflight position word for these four single-variant elements.
export function positionWord({x, y, visible}) {
  return x + y * 32 + visible.reduce((bits, show, i) => bits + (show ? 2048 << i : 0), 0);
}

export function place(field, x, y) {
  return {
    x: Math.min(columns - field.width, Math.max(0, Math.round(x))),
    y: Math.min(rows - 1, Math.max(0, Math.round(y)))
  };
}

export function intersects(a, b) {
  return a.y === b.y && a.x < b.x + b.width && b.x < a.x + a.width;
}

export function visibleFields(layout, profile) {
  const flag = 2048 << (profile - 1);
  return fields.filter(f => positionWord(layout.elements[f.id]) & flag)
    .map(f => ({...f, ...layout.elements[f.id]}));
}
