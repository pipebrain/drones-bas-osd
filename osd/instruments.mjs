import { defaults, visibleFields } from './layout.mjs';

const ascii = new TextEncoder();
const modes = {ANGLE:'ANGL', HORIZON:'HOR ', ACRO:'ACRO'};
const two = n => String(n).padStart(2,'0');

function clock(time) {
  const seconds = Math.max(0, Math.floor(time));
  return Math.floor(seconds / 60) + ':' + two(seconds % 60);
}

// Match the firmware's lrintf rounding at exact half steps, including negatives.
function nearest(value) {
  const floor = Math.floor(value);
  return value - floor === 0.5 && floor % 2 === 0 ? floor : Math.round(value);
}

function angle(symbol, degrees) {
  if (!Number.isFinite(degrees)) return [];
  const tenths = nearest(degrees * 10);
  const magnitude = Math.abs(tenths);
  const value = (tenths < 0 ? '-' : ' ') + two(Math.floor(magnitude / 10)) + '.' + magnitude % 10;
  return [symbol, ...ascii.encode(value)];
}

function altitude(metres) {
  if (!Number.isFinite(metres)) return [0x7f, 0x2d];
  const cm = nearest(metres * 100);
  const tenths = nearest(Math.fround(Math.fround(cm / 100) * 10));
  return [0x7f, ...ascii.encode((tenths / 10).toFixed(1)), 0x0c];
}

function speed(mps) {
  if (!Number.isFinite(mps) || mps < 0) return [0x70, 0x2d, 0x9e];
  const kph = Math.trunc(nearest(mps * 100) * 36 / 1000);
  return [0x70, ...ascii.encode(String(kph).padStart(3)), 0x9e];
}

const formatters = {
  MAIN_BATT_VOLTAGE: t => [0x90, ...ascii.encode(t.volts.toFixed(t.volts < 10 ? 2 : 1)), 0x06],
  FLYMODE: t => ascii.encode(modes[t.mode]),
  THROTTLE_POSITION: t => [0x04, ...ascii.encode(String(Math.round(t.throttlePct)).padStart(3))],
  TIMER_1: t => [0x9b, ...ascii.encode(clock(t.timeS).padStart(5,'0'))],
  TIMER_2: t => Number.isFinite(t.armedTimeS)
    ? [0x9c, ...ascii.encode(clock(t.armedTimeS).padStart(5,'0'))] : [],
  MAH_DRAWN: t => Number.isFinite(t.usedMah) && t.usedMah >= 0
    ? [...ascii.encode(String(Math.trunc(t.usedMah)).padStart(4)), 0x07] : [],
  CROSSHAIRS: () => [0x72, 0x73, 0x74],
  DISARMED: t => t.armed === false ? ascii.encode('DISARMED') : [],
  GPS_SPEED: t => speed(t.speedMps),
  ALTITUDE: t => altitude(t.altitudeM),
  PITCH_ANGLE: t => angle(0x15, t.pitchDeg),
  ROLL_ANGLE: t => angle(0x14, t.rollDeg)
};

export function readout({volts, mode, throttlePct, timeS}) {
  return [volts.toFixed(1) + ' V', mode, Math.round(throttlePct) + '%', clock(timeS)].join(' · ');
}

export function writeFrame(overlay, telemetry, visible) {
  overlay.accept([2]);
  for (const {id,x,y} of visible) {
    const bytes = formatters[id](telemetry);
    if (bytes.length) overlay.accept([3,y,x,0,...bytes]);
  }
  overlay.accept([4]);
}

export function drawInstruments(overlay, telemetry, layout = defaults()) {
  writeFrame(overlay, telemetry, visibleFields(layout, layout.activeProfile));
  return readout(telemetry);
}
