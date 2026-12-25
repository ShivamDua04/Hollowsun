/** Small DOM helpers. The HUD only writes to the page when a value really changes. */

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

type Child = Node | string | null | undefined | false;
interface Props { class?: string; id?: string; title?: string; html?: string; data?: Record<string, string>; on?: Partial<Record<keyof HTMLElementEventMap, (e: Event) => void>>; attr?: Record<string, string> }

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props | string = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag), p: Props = typeof props === 'string' ? { class: props } : props;
  if (p.class) e.className = p.class;
  if (p.id) e.id = p.id;
  if (p.title) e.title = p.title;
  if (p.html !== undefined) e.innerHTML = p.html;
  if (p.data) Object.assign(e.dataset, p.data);
  if (p.attr) for (const [k, v] of Object.entries(p.attr)) e.setAttribute(k, v);
  if (p.on) for (const [k, fn] of Object.entries(p.on)) e.addEventListener(k, fn as (e: Event) => void);
  for (const c of children) if (c) e.append(c);
  return e;
}

export const button = (label: Child | Child[], cls: string, fn: () => void, attr?: Record<string, string>) =>
  el('button', { class: cls, attr: { type: 'button', ...attr }, on: { click: fn } }, ...(Array.isArray(label) ? label : [label]));

/** Remembers what was last written to one element. */
export class Live<T extends HTMLElement | SVGElement = HTMLElement> {
  private last = new Map<string, string | boolean>();
  constructor(readonly el: T) {}
  private fresh(key: string, v: string | boolean) { if (this.last.get(key) === v) return false; this.last.set(key, v); return true; }
  text(v: string) { if (this.fresh('text', v)) this.el.textContent = v; return this; }
  style(name: string, v: string) { if (this.fresh(name, v)) this.el.style.setProperty(name, v); return this; }
  toggle(cls: string, on: boolean) { if (this.fresh(`.${cls}`, on)) this.el.classList.toggle(cls, on); return this; }
  /** Horizontal fill of a bar. Rounded so tiny changes do not touch the page. */
  fill(v: number) { return this.style('transform', `scaleX(${Math.max(0, Math.min(1, v)).toFixed(3)})`); }
  /** Restarts a CSS animation carried by a class. */
  kick(cls: string) { this.el.classList.remove(cls); void (this.el as HTMLElement).getBoundingClientRect(); this.el.classList.add(cls); this.last.set(`.${cls}`, true); return this; }
}
export const live = <T extends HTMLElement | SVGElement>(e: T) => new Live(e);

export const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
export const calmMotion = matchMedia('(prefers-reduced-motion: reduce)');
