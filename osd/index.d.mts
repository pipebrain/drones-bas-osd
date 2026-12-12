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
}

export interface OsdLayout {
  version: 2;
  format: 'PAL';
  activeProfile: 1 | 2 | 3;
  elements: Record<'MAIN_BATT_VOLTAGE' | 'THROTTLE_POSITION' | 'FLYMODE' | 'TIMER_1' |
    'ALTITUDE' | 'CROSSHAIRS' | 'DISARMED' | 'GPS_SPEED' | 'MAH_DRAWN' | 'PITCH_ANGLE' |
    'ROLL_ANGLE' | 'TIMER_2',
    { x: number; y: number; visible: [boolean, boolean, boolean] }>;
}

export interface OsdSurface {
  readonly canvas: HTMLCanvasElement;
  readonly revision: number;
}

export function createOsd(fontSource?: string): OsdSurface & {
  update(telemetry: OsdTelemetry): string | undefined;
  setLayout(layout: OsdLayout | LegacyLayout): void;
  clear(): void;
  dispose(): void;
};

export interface LegacyLayout extends Omit<OsdLayout,'version' | 'elements'> {
  version: 1;
  elements: Pick<OsdLayout['elements'],'MAIN_BATT_VOLTAGE' | 'THROTTLE_POSITION' | 'FLYMODE' | 'TIMER_1'>;
}
