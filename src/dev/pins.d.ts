/** Where the eye is and which way it looks: metres, radians (yaw 0 looks along -z), the field of view in degrees. */
export interface PinView { x: number; y: number; z: number; yaw: number; pitch: number; fov?: number }
export interface PinGame {
  renderer?: unknown;
  canvas?: HTMLCanvasElement;
  view?: () => PinView | null;
  go?: (view: PinView, also: Record<string, string>) => void;
  about?: () => Record<string, string | number | null | undefined>;
  also?: () => Record<string, string | number>;
  opened?: () => void;
  closed?: () => void;
  page?: string | null;
  save?: string;
  key?: string;
}
export function pins(game?: PinGame): { open: () => Promise<void>; view: () => PinView | null; go: (view: PinView, also: Record<string, string>) => void; address: () => string };
