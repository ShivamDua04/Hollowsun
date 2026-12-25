import { WorldGen } from './worldgen';
import { buildMesh, type MeshData } from './mesher';

export type Job =
  | { type: 'init'; seed: number }
  | { type: 'gen'; cx: number; cz: number }
  | { type: 'mesh'; cx: number; cz: number; chunks: Uint8Array<ArrayBuffer> };

export type Result =
  | { type: 'gen'; seed: number; cx: number; cz: number; blocks: Uint8Array<ArrayBuffer> }
  | {
    type: 'mesh'; seed: number; cx: number; cz: number; chunks: Uint8Array<ArrayBuffer>;
    solid: MeshData | null; cutout: MeshData | null; water: MeshData | null; deep: MeshData | null; inner: MeshData | null; light: Uint8Array; top: number;
  };

let gen: WorldGen;
const post = (r: Result, transfer: Transferable[]) => (self as unknown as Worker).postMessage(r, transfer);

self.onmessage = (e: MessageEvent<Job>) => {
  const job = e.data;
  if (job.type === 'init') {
    gen = new WorldGen(job.seed);
  } else if (job.type === 'gen') {
    const blocks = gen.generate(job.cx, job.cz) as Uint8Array<ArrayBuffer>;
    post({ type: 'gen', seed: gen.seed, cx: job.cx, cz: job.cz, blocks }, [blocks.buffer]);
  } else {
    const m = buildMesh(job.chunks, job.cx, job.cz, gen);
    const transfer: Transferable[] = [job.chunks.buffer, m.light.buffer];
    for (const d of [m.solid, m.cutout, m.water, m.deep, m.inner]) {
      if (d) for (const a of [d.position, d.normal, d.tex, d.light, d.tint]) transfer.push(a.buffer as ArrayBuffer);
    }
    post({ type: 'mesh', seed: gen.seed, cx: job.cx, cz: job.cz, chunks: job.chunks, ...m }, transfer);
  }
};
