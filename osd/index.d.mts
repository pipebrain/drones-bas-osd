export interface OsdTelemetry {
  readonly volts: number;
  readonly mode: 'ANGLE' | 'ACRO' | 'HORIZON';
  readonly throttlePct: number;
  readonly timeS: number;
}

export interface OsdLayout {
  version: 1;
  format: 'PAL';
  activeProfile: 1 | 2 | 3;
  elements: Record<'MAIN_BATT_VOLTAGE' | 'THROTTLE_POSITION' | 'FLYMODE' | 'TIMER_1',
    { x: number; y: number; visible: [boolean, boolean, boolean] }>;
}

export interface OsdSurface {
  readonly canvas: HTMLCanvasElement;
  readonly revision: number;
}

export function createOsd(fontSource: string): OsdSurface & {
  update(telemetry: OsdTelemetry): string | undefined;
  setLayout(layout: OsdLayout): void;
  clear(): void;
  dispose(): void;
};
