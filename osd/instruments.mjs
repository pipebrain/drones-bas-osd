import { defaults, visibleFields } from './layout.mjs';

const ascii = new TextEncoder();
const modes = {ANGLE: 'ANGL', HORIZON: 'HOR ', ACRO: 'ACRO'};
const two = n => String(n).padStart(2, '0');

export function drawInstruments(overlay, {volts, mode, throttlePct, timeS}, layout = defaults()) {
  const seconds = Math.max(0, Math.floor(timeS));
  const mins = Math.floor(seconds / 60);
  const clock = mins + ':' + two(seconds % 60);
  const throttle = Math.round(throttlePct);
  const battery = volts.toFixed(volts < 10 ? 2 : 1);
  const glyphs = {
    MAIN_BATT_VOLTAGE: [0x90, ...ascii.encode(battery), 0x06],
    FLYMODE: ascii.encode(modes[mode]),
    THROTTLE_POSITION: [0x04, ...ascii.encode(String(throttle).padStart(3))],
    TIMER_1: [0x9b, ...ascii.encode(clock.padStart(5, '0'))]
  };
  overlay.accept([2]);
  for (const {id, x, y} of visibleFields(layout, layout.activeProfile)) {
    overlay.accept([3, y, x, 0, ...glyphs[id]]);
  }
  overlay.accept([4]);
  return [volts.toFixed(1) + ' V', mode, throttle + '%', clock].join(' · ');
}
