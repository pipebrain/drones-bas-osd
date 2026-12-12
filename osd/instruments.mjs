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

function altitudeValue(metres, units) {
  if (!Number.isFinite(metres)) return NaN;
  const cm = nearest(metres * 100);
  const scaled = units === 0 ? Math.fround(cm * Math.fround(3.28084)) : cm;
  return Math.fround(scaled / 100);
}

function altitude(value, units) {
  if (!Number.isFinite(value)) return [0x7f, 0x2d];
  const tenths = nearest(Math.fround(value * 10));
  return [0x7f, ...ascii.encode((tenths / 10).toFixed(1)), units===0 ? 0x0f : 0x0c];
}

function speed(mps, units) {
  const symbol = units===1 ? 0x9e : 0x9d;
  if (!Number.isFinite(mps) || mps < 0) return [0x70, 0x2d, symbol];
  const cm = nearest(mps * 100);
  const value = Math.trunc(units===1 ? cm * 36 / 1000 : cm * 10000 / 5080 / 88);
  return [0x70, ...ascii.encode(String(value).padStart(3)), symbol];
}

function timerValue(t,src) {
  if (src===0 || (src===3 && t.armed===false)) return t.timeS;
  if (src===2) return t.lastArmedTimeS;
  if (src===1 || t.armed) return t.armedTimeS;
}

function timerBytes(t,{src,precision},time) {
  if (!Number.isFinite(time) || time<0) return [];
  const fly = src===3 ? t.armed : src!==0;
  const us = Math.round(time*1e6);
  const digits = [0,2,1][precision];
  const fraction = digits ? '.'+two(Math.trunc(us/10000)%100).slice(0,digits) : '';
  return [fly ? 0x9c : 0x9b, ...ascii.encode(clock(us/1e6).padStart(5,'0')+fraction)];
}

function warningText(t,settings,over) {
  const flags = settings.warnings;
  if (flags.critical && t.batteryState==='critical') return ' LAND NOW';
  if (flags.low && t.batteryState==='low') return 'LOW BATTERY';
  if (flags.capacity && t.armed && over) return 'OVER CAP';
  return '';
}

const formatters = {
  MAIN_BATT_VOLTAGE: t => [0x90, ...ascii.encode(t.volts.toFixed(t.volts < 10 ? 2 : 1)), 0x06],
  FLYMODE: t => ascii.encode(modes[t.mode]),
  THROTTLE_POSITION: t => [0x04, ...ascii.encode(String(Math.round(t.throttlePct)).padStart(3))],
  MAH_DRAWN: t => Number.isFinite(t.usedMah) && t.usedMah >= 0
    ? [...ascii.encode(String(Math.trunc(t.usedMah)).padStart(4)), 0x07] : [],
  CROSSHAIRS: () => [0x72, 0x73, 0x74],
  DISARMED: t => t.armed === false ? ascii.encode('DISARMED') : [],
  GPS_SPEED: (t,s) => speed(t.speedMps,s.units),
  PITCH_ANGLE: t => angle(0x15, t.pitchDeg),
  ROLL_ANGLE: t => angle(0x14, t.rollDeg)
};

export function readout({volts, mode, throttlePct, timeS}) {
  return [volts.toFixed(1) + ' V', mode, Math.round(throttlePct) + '%', clock(timeS)].join(' · ');
}

export function writeFrame(overlay, t, visible, settings) {
  const over = settings.capacity > 0 && t.usedMah >= settings.capacity;
  overlay.accept([2]);
  for (const {id,x,y,timer} of visible) {
    let bytes, blink = false;
    if (timer !== undefined) {
      const config = settings.timers[timer];
      const time = timerValue(t,config.src);
      bytes = timerBytes(t,config,time);
      blink = config.alarm > 0 && time >= config.alarm*60;
    } else if (id==='ALTITUDE') {
      const value = altitudeValue(t.altitudeM,settings.units);
      bytes = altitude(value,settings.units);
      blink = t.armed && Math.trunc(value) >= settings.altitude;
    } else if (id==='WARNINGS') {
      bytes = ascii.encode(warningText(t,settings,over));
      blink = true;
    } else {
      bytes = formatters[id](t,settings);
      if (id==='MAH_DRAWN') blink = over;
      if (id==='MAIN_BATT_VOLTAGE') blink = t.batteryState==='low' || t.batteryState==='critical';
    }
    if (bytes.length) overlay.accept([3,y,x,blink ? 64 : 0,...bytes]);
  }
  overlay.accept([4]);
}

export function drawInstruments(overlay, telemetry, layout = defaults()) {
  writeFrame(overlay, telemetry, visibleFields(layout, layout.activeProfile), layout.settings);
  return readout(telemetry);
}
