import { build } from 'esbuild';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

type Handler = (request: {
  method: string;
  path: string;
  query: Record<string, string>;
  body?: unknown;
  user?: unknown;
}) => Promise<{ status: number; data: any }>;

/** Bundles the EdgeBoard router (JSON imports included) with an isolated SQLite file. */
export async function loadEdgeboardHandler(): Promise<Handler> {
  process.env.EDGEBOARD_DB ??= join(mkdtempSync(join(tmpdir(), 'edgeboard-route-')), 'edgeboard.sqlite3');
  const result = await build({
    entryPoints: [new URL('../../../apps/edgeboard/backend/index.ts', import.meta.url).pathname],
    bundle: true,
    platform: 'node',
    format: 'esm',
    write: false,
    external: ['node:*'],
    logLevel: 'silent',
  });
  const code = result.outputFiles[0].text;
  const module = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
  return module.handler as Handler;
}
