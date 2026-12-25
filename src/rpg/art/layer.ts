/** One painted shape. Paths are SVG path data on a 100 by 100 canvas. */
export interface Layer {
  d: string;
  /** Flat colour, or a gradient from the first to the second colour. */
  fill?: string | [string, string];
  /** Gradient line as x0, y0, x1, y1. Defaults to top-left to bottom-right. */
  line?: [number, number, number, number];
  stroke?: string; width?: number;
  /** Light the shape gives off. */
  glow?: string;
  alpha?: number;
}
export const fill = (d: string, f: Layer['fill'], o: Partial<Layer> = {}): Layer => ({ d, fill: f, ...o });
export const line = (d: string, stroke: string, width: number, o: Partial<Layer> = {}): Layer => ({ d, stroke, width, ...o });
export const dot = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;
