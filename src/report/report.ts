import type * as THREE from 'three';
import type { Actor, Ctx } from '../core/contract';
import { encode, fileName, REPORT_FORMAT, type World } from './backup';
import { binds } from '../controls/keys';
import { remember } from './feedback';
import type { Journal } from './journal';

/** What the report needs from the game, which main.ts provides. */
export interface ReportHooks {
  readonly ctx: Ctx;
  readonly renderer: THREE.WebGLRenderer;
  /** The world as a save file would hold it, or null before there is one. */
  world(): World | null;
  frameRate(): number;
  pixelRatio(): number;
  /** Stops the action and lets go of the mouse so the player can type. */
  hold(): void;
}

/** Actors this far from the player go into a report. */
const NEAR = 60;
const round = (n: number) => Math.round(n * 100) / 100;

/**
 * F8, from anywhere: a screenshot, the whole save, settings, the machine, what is around the player and the last minute of
 * events, with a line from the player, all in one file to send. Keys go to the note box only while it is open.
 */
export class Reporter {
  private box = document.createElement('div');
  private field = document.createElement('input');
  private draft: Record<string, unknown> | null = null;
  private wantShot = false;
  private shot: string | null = null;

  constructor(private hooks: ReportHooks, private journal: Journal) {
    this.box.id = 'report';
    this.box.hidden = true;
    const say = document.createElement('p');
    say.textContent = 'Something wrong? Say what, in a line. Enter saves the report, Esc saves it without one.';
    this.field.type = 'text'; this.field.maxLength = 400; this.field.autocomplete = 'off'; this.field.spellcheck = false;
    this.field.placeholder = 'The Goroth fight felt unfair';
    this.box.append(say, this.field);
    document.body.append(this.box);
    // Capture, ahead of every other listener: while the box is open no key reaches the game or the menus.
    for (const type of ['keydown', 'keyup', 'keypress'] as const) addEventListener(type, (e) => this.key(e), true);
  }

  get open() { return !this.box.hidden; }

  private key(e: KeyboardEvent) {
    if (!this.open) { if (e.type === 'keydown' && binds.action(e.code) === 'report' && !e.repeat && !binds.waiting) { e.preventDefault(); e.stopImmediatePropagation(); this.begin(); } return; }
    e.stopImmediatePropagation();
    if (e.type !== 'keydown') return;
    // Whatever took the focus away, the next key still lands in the box.
    if (document.activeElement !== this.field) this.field.focus({ preventScroll: true });
    if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); this.finish(this.field.value.trim()); }
    else if (e.code === 'Escape') { e.preventDefault(); this.finish(''); }
    // Tab would carry the focus out of the box and the rest of the note with it.
    else if (binds.action(e.code) === 'report' || e.code === 'Tab') e.preventDefault();
  }

  /** Takes everything down at the moment of the press, then asks for a line. */
  begin() {
    if (this.open) return;
    this.draft = this.gather();
    this.shot = null; this.wantShot = true;
    this.hooks.hold();
    this.field.value = '';
    this.box.hidden = false;
    this.field.focus({ preventScroll: true });
  }

  /** Called right after each frame is drawn, while the picture is still there to copy. */
  frame() {
    if (!this.wantShot) return;
    this.wantShot = false;
    const view = this.hooks.renderer.domElement, scale = Math.min(1, 1280 / view.width), c = document.createElement('canvas');
    c.width = Math.round(view.width * scale); c.height = Math.round(view.height * scale);
    c.getContext('2d')!.drawImage(view, 0, 0, c.width, c.height);
    this.shot = c.toDataURL('image/jpeg', 0.85);
  }

  private finish(note: string) {
    this.box.hidden = true;
    this.field.blur();
    const report = { ...this.draft, note, screenshot: this.shot };
    this.draft = null;
    const name = fileName('report');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(report)], { type: 'application/json' }));
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
    remember(note, name);
    this.hooks.ctx.ui.toast(`Report saved as ${name}. To send it, choose Send feedback in the pause menu.`);
  }

  private gather(): Record<string, unknown> {
    const { ctx: c, renderer } = this.hooks, p = c.player, world = this.hooks.world();
    const gl = renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info');
    const q = (c.story as { trackedQuest?: { title: string } | null }).trackedQuest, h = c.rpg.homestead, f = c.combat;
    return {
      format: REPORT_FORMAT, version: 1, build: __BUILD__, made: new Date().toISOString(),
      machine: {
        browser: navigator.userAgent, platform: navigator.platform, language: navigator.language,
        screen: [screen.width, screen.height], window: [innerWidth, innerHeight], pixelRatio: devicePixelRatio,
        gpu: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER), vendor: info ? gl.getParameter(info.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
        memory: (navigator as { deviceMemory?: number }).deviceMemory ?? null, cores: navigator.hardwareConcurrency,
      },
      performance: { fps: this.hooks.frameRate(), renderScale: this.hooks.pixelRatio(), draws: renderer.info.render.calls, triangles: renderer.info.render.triangles },
      settings: { ...c.settings },
      game: {
        screen: c.ui.screen, mode: c.mode, stakes: c.stakes.label, time: round(c.time), sky: round(c.sky.time), night: c.sky.isNight,
        firstPerson: c.cam.first, cinematic: c.cam.inCinematic, site: c.sites(p.pos.x, p.pos.z, 0)[0]?.id ?? null,
      },
      player: {
        pos: [round(p.pos.x), round(p.pos.y), round(p.pos.z)], vel: [round(p.vel.x), round(p.vel.y), round(p.vel.z)], yaw: round(p.yaw), pitch: round(p.pitch),
        flying: p.flying, onGround: p.onGround, inWater: p.inWater,
        held: c.rpg.held ? { ...c.rpg.held } : null, garb: c.rpg.garb, level: c.rpg.level, ash: c.rpg.ash,
        hp: round(f.hp), maxHp: f.maxHp, dread: round(f.dread), stamina: round(f.stamina), dead: f.dead, inCombat: f.inCombat, lockOn: f.lockOn?.kind ?? null,
      },
      story: { chapter: c.story.chapter, quest: q?.title ?? null, slain: [...c.story.slain] },
      home: { hearth: h.hearth && [h.hearth.x, h.hearth.y, h.hearth.z], safety: h.safety?.score ?? null, raid: h.besieged() },
      actors: c.actors.list.filter((a) => a !== c.actors.player && a.pos.distanceTo(p.pos) < NEAR).map((a) => this.actor(a)),
      events: this.journal.events(),
      errors: this.journal.errors(),
      save: world && encode(world),
    };
  }

  /** Whatever an actor will say about itself: the shared fields, and the mind of a creature if it has one. */
  private actor(a: Actor) {
    const m = a as Actor & { mood?: string; aware?: boolean; elite?: boolean; phase?: number; acting?: boolean };
    return {
      id: a.id, kind: a.kind, team: a.team, boss: a.isBoss, alive: a.alive, hp: round(a.hp), maxHp: a.maxHp,
      pos: [round(a.pos.x), round(a.pos.y), round(a.pos.z)], distance: round(a.pos.distanceTo(this.hooks.ctx.player.pos)),
      ...(m.mood !== undefined && { mood: m.mood, aware: m.aware, elite: m.elite, acting: m.acting }),
      ...(m.phase !== undefined && { phase: m.phase }),
    };
  }
}
