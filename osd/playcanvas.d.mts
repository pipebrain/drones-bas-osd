import type { FlightOsd } from './flight.mjs';
import type * as pc from 'playcanvas';

export function attachOsdQuad(
  engine: typeof pc, app: pc.AppBase, head: pc.Entity, surface: FlightOsd,
  options?: { distance?: number; width?: number; height?: number; layer?: number }
): { quad: pc.Entity; texture: pc.Texture; dispose(): void };
