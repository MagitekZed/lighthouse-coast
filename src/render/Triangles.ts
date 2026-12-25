// Loose triangles rebuilt every frame, for light: each corner carries whatever its
// shader needs to know about where it lies in the beam.
import { Buffer, BufferUsage, Geometry, Mesh, type Shader } from 'pixi.js';
import { discardMesh } from './discard';

export class Triangles {
  readonly mesh: Mesh<Geometry, Shader>;
  private readonly words: number;
  private readonly buffer: Buffer;
  private data: Float32Array<ArrayBuffer>;
  private corners = 0;

  /** `layout` names each attribute and says how many floats it takes, in order. */
  constructor(private readonly shader: Shader, layout: Readonly<Record<string, 2 | 3>>, room: number) {
    this.words = Object.values(layout).reduce((a, n) => a + n, 0);
    this.data = new Float32Array(room * this.words);
    this.buffer = new Buffer({ data: this.data, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST, shrinkToFit: false });
    let word = 0;
    const attributes = Object.fromEntries(Object.entries(layout).map(([name, n]) => {
      const at = { buffer: this.buffer, format: `float32x${n}` as const, stride: this.words * 4, offset: word * 4 };
      word += n;
      return [name, at];
    }));
    this.mesh = new Mesh({ geometry: new Geometry({ attributes }), shader });
    // Two lamps on one patch of water light it once: the brighter wins.
    this.mesh.blendMode = 'max';
  }

  begin(): void {
    this.corners = 0;
  }

  corner(...values: number[]): void {
    if ((this.corners + 1) * this.words > this.data.length) {
      const more = new Float32Array(this.data.length * 2);
      more.set(this.data);
      this.data = more;
    }
    const from = this.corners++ * this.words;
    // Not `set`: this runs thousands of times a frame, and a plain loop is many times quicker.
    for (let i = 0; i < values.length; i++) this.data[from + i] = values[i]!;
  }

  end(): void {
    this.mesh.visible = this.corners > 0;
    // No index buffer: the vertex count is read from the length of the data itself.
    if (this.corners > 0) this.buffer.data = this.data.subarray(0, this.corners * this.words);
  }

  destroy(): void {
    discardMesh(this.mesh);
    this.shader.destroy();
  }
}

/** Position, position along and across the beam's axis, then half arc, range and glow. */
export const BEAM_CORNER = { aPosition: 2, aRel: 2, aBeam: 3 } as const;

/** Added to the glow of a faint light, which is how a shader knows one. */
export const FAINT = 2;

/** A beam as a fan of triangles from its lamp to the outline of what it can see. */
export function fan(out: Triangles, x: number, y: number, axis: number, outline: readonly number[], halfArc: number, range: number, glow: number): void {
  const c = Math.cos(axis);
  const s = Math.sin(axis);
  const corner = (i: number): void => {
    const dx = outline[i]! - x;
    const dy = outline[i + 1]! - y;
    out.corner(outline[i]!, outline[i + 1]!, dx * c + dy * s, dy * c - dx * s, halfArc, range, glow);
  };
  for (let i = 0; i + 3 < outline.length; i += 2) {
    out.corner(x, y, 0, 0, halfArc, range, glow);
    corner(i);
    corner(i + 2);
  }
}
