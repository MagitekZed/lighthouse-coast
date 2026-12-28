// Long work shared out between processes. Every job is worked out from what it is given and nothing else, so the
// answers are the same, and come back in the same order, however many hands there are.
import { fork, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';

export interface Work<J, R> {
  readonly name: string;
  readonly run: (job: J) => R;
}
interface Task { readonly name: string; readonly i: number; readonly job: unknown }
interface Done { readonly i: number; readonly result: unknown }

const known = new Map<string, (job: never) => unknown>();
/** Work that may be handed to another process. Both sides know it by its name. */
export function work<J, R>(name: string, run: (job: J) => R): Work<J, R> {
  known.set(name, run);
  return { name, run };
}

/** What the script is called with in a process that only lends a hand. */
export const HAND = 'lend-a-hand';
export function lendHand(): void {
  process.on('message', ({ name, i, job }: Task) => process.send!({ i, result: known.get(name)!(job as never) } satisfies Done));
  process.on('disconnect', () => process.exit());
  process.send!('ready');
}

const RUNNER = fileURLToPath(new URL('../node_modules/vite-node/vite-node.mjs', import.meta.url));
const SCRIPT = fileURLToPath(new URL('./solve.ts', import.meta.url));
let wanted = 1;
let hired: ChildProcess[] = [];
/** How many processes may share the work from now on. */
export const useHands = (n: number): void => { wanted = Math.max(1, Math.floor(n)); };
export function letGo(): void {
  for (const c of hired) c.disconnect();
  hired = [];
}

/** Do every job, and give the results in the order of the jobs. */
export async function spread<J, R>({ name, run }: Work<J, R>, jobs: readonly J[]): Promise<R[]> {
  if (wanted === 1 || jobs.length < 2) return jobs.map(run);
  const more = Array.from({ length: Math.min(wanted, jobs.length) - hired.length }, () => fork(RUNNER, [SCRIPT, HAND], { serialization: 'advanced' }));
  hired.push(...more);
  await Promise.all(more.map((c) => once(c, 'message')));
  return new Promise((done, fail) => {
    const results: R[] = [];
    let next = 0;
    let left = jobs.length;
    for (const c of hired) {
      const give = (): void => {
        if (next < jobs.length) c.send({ name, i: next, job: jobs[next++] } satisfies Task);
      };
      c.removeAllListeners('message').removeAllListeners('exit');
      c.on('message', ({ i, result }: Done) => {
        results[i] = result as R;
        if (--left === 0) done(results);
        else give();
      });
      c.on('exit', () => { if (left > 0) fail(new Error(`A process gave up on its share of the work (${name})`)); });
      give();
    }
  });
}
