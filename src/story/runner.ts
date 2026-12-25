import type { Line } from '../core/contract';
import type { UI } from '../ui/ui';
import type { SceneOptions } from '../ui/dialogue';
import type { Beat, Memory, Script } from './types';

/**
 * Plays a script through the dialogue box. Answers are remembered as flags, and any `do` on the
 * chosen options is handed back at the end, once nobody is talking.
 */
export function perform(ui: UI, script: Script, m: Memory, done: (acts: string[]) => void, opts?: SceneOptions) {
  const acts: string[] = [];
  const run = (beats: readonly Beat[]) => {
    const lines: Line[] = [];
    let rest = [...beats];
    while (rest.length) {
      const b = rest.shift()!;
      if ('when' in b) { rest = [...(b.when(m) ? b.then : b.otherwise ?? []), ...rest]; continue; }
      if (!('ask' in b)) { lines.push({ who: b[0], text: b[1] }); continue; }
      const options = b.options.filter((o) => o.if?.(m) ?? true), after = rest;
      lines.push({ who: b.ask[0], text: b.ask[1], choices: options.map((o) => o.say) });
      ui.dialogue(lines, (i) => {
        const o = options[i] ?? options[0];
        if (o.flag) m.flags.add(o.flag);
        if (o.do) acts.push(o.do);
        run([...(o.then ?? []), ...after]);
      }, opts);
      return;
    }
    if (lines.length) ui.dialogue(lines, () => done(acts), opts); else done(acts);
  };
  run(script);
}
