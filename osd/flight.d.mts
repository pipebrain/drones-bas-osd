import type { OsdSurface } from './index.mjs';

export interface FlightOsd extends OsdSurface {
  setImmersive(active: boolean): void;
  dispose(): void;
}

export function mountFlightOsd(fontSource?: string): FlightOsd;

declare global {
  interface Window { dronesBasOsd?: FlightOsd }
}
