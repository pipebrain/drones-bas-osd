const ascii = new TextEncoder();
export function drawInstruments(overlay, {volts, mode, throttlePct, timeS}) {
  const elapsed = Math.max(0, Math.floor(timeS));
  const clock = Math.floor(elapsed / 60) + ':' + String(elapsed % 60).padStart(2, '0');
  const throttle = Math.round(throttlePct) + '%';
  const battery = volts.toFixed(1);
  overlay.accept([2]);
  overlay.accept([3, 1, 1, 0, 0x90, ...ascii.encode(battery), 0x06]);
  overlay.accept([3, 1, 29 - mode.length, 0, ...ascii.encode(mode)]);
  overlay.accept([3, 14, 1, 0, 0x04, ...ascii.encode(' ' + throttle)]);
  overlay.accept([3, 14, Math.max(0, 28 - clock.length), 0, 0x9b, ...ascii.encode(clock)]);
  overlay.accept([4]);
  return [battery + ' V', mode, throttle, clock].join(' · ');
}
