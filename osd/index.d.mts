export interface OsdTelemetry {
  readonly volts: number;
  readonly mode: 'ANGLE' | 'ACRO' | 'HORIZON';
  readonly throttlePct: number;
  readonly timeS: number;
  readonly speedMps?: number;
  readonly altitudeM?: number;
  readonly pitchDeg?: number;
  readonly rollDeg?: number;
  readonly armed?: boolean;
  readonly usedMah?: number;
  readonly armedTimeS?: number;
  readonly lastArmedTimeS?: number;
  readonly batteryState?: 'ok' | 'low' | 'critical';
}

export interface TimerSettings {
  src: 0 | 1 | 2 | 3;
  precision: 0 | 1 | 2;
  alarm: number;
}

export interface OsdLayout {
  version: 3;
  settings: {
    units: 0 | 1 | 2;
    altitude: number;
    capacity: number;
    warnings: {low:boolean; critical:boolean; capacity:boolean};
    timers: [TimerSettings,TimerSettings];
  };
  format: 'PAL';
  activeProfile: 1 | 2 | 3;
  elements: Record<'MAIN_BATT_VOLTAGE' | 'THROTTLE_POSITION' | 'FLYMODE' | 'TIMER_1' |
    'ALTITUDE' | 'CROSSHAIRS' | 'DISARMED' | 'GPS_SPEED' | 'MAH_DRAWN' | 'PITCH_ANGLE' |
    'ROLL_ANGLE' | 'TIMER_2' | 'WARNINGS',
    { x: number; y: number; visible: [boolean, boolean, boolean] }>;
}

export interface OsdSurface {
  readonly canvas: HTMLCanvasElement;
  readonly revision: number;
}

export function createOsd(fontSource?: string): OsdSurface & {
  update(telemetry: OsdTelemetry): string | undefined;
  setLayout(layout: OsdLayout | LayoutV2 | LegacyLayout): void;
  clear(): void;
  dispose(): void;
};

export interface LegacyLayout extends Omit<OsdLayout,'version' | 'elements' | 'settings'> {
  version: 1;
  elements: Pick<OsdLayout['elements'],'MAIN_BATT_VOLTAGE' | 'THROTTLE_POSITION' | 'FLYMODE' | 'TIMER_1'>;
}

export interface LayoutV2 extends Omit<OsdLayout,'version' | 'elements' | 'settings'> {
  version: 2;
  elements: Omit<OsdLayout['elements'],'WARNINGS'>;
}
