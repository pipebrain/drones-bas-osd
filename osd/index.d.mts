export interface OsdTelemetry {
  readonly volts: number;
  readonly mode: 'ANGLE' | 'ACRO' | 'HORIZON';
  readonly throttlePct: number;
  readonly timeS: number;
}

export interface OsdSurface {
  readonly canvas: HTMLCanvasElement;
  readonly revision: number;
}

export function createOsd(fontSource: string): OsdSurface & {
  update(telemetry: OsdTelemetry): string | undefined;
  clear(): void;
  dispose(): void;
};
