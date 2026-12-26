import * as THREE from 'three';
import type { Ctx, Humanoid, HumanoidAnim, HumanoidLook, WeaponId } from '../../core/contract';
import { makeHumanoid } from '../../models/humanoid';
import type { EnemyStats } from '../enemy';
import { Creature, type Script, type SpawnOpts } from './creature';
import { ease } from './motion';

/** Seconds between the parry cue and the blow. */
const WARNING = 0.42;
/** How long each swing takes to connect, learned from the last time it did. */
const REACH = new Map<string, number>();

/**
 * Enemies with a human shape. The figure comes from the shared humanoid model; each kind adds its own
 * gear as a second mesh. Gear follows the hands, or hangs behind and above the body with some slack,
 * because the humanoid does not expose its torso and head joints.
 */
export abstract class Walker extends Creature {
  protected man: Humanoid;
  protected pace = 1;

  constructor(ctx: Ctx, kind: string, at: THREE.Vector3, stats: EnemyStats, o: SpawnOpts, look: HumanoidLook, weapon: WeaponId | null) {
    super(ctx, kind, at, stats, o);
    this.man = makeHumanoid(look);
    this.man.setWeapon(weapon, null);
    this.body.add(this.man.root);
    if (this.riseTime > 0.5) this.man.play('rise');
  }

  protected act(anim: HumanoidAnim, o?: { speed?: number; loop?: boolean }) { this.man.play(anim, o); }
  /** A spark runs up the blade: the same warning for every armed enemy. */
  protected glint() {
    this.man.blade(_a, _b);
    this.ctx.fx.burst(_b, { color: this.accent, count: 6, speed: 1.6, size: 0.08, seconds: 0.3 });
    this.ctx.fx.light(_b, { color: this.accent, intensity: 1.4, radius: 3, seconds: 0.35 });
  }
  /** Telegraph, swing, and the blow on the animation's own impact frame. */
  protected *strike(anim: HumanoidAnim, seconds: number, blow: () => void, o: { ready?: HumanoidAnim; turn?: number; pitch?: number; speed?: number; step?: number; creep?: number } = {}): Script {
    this.act(o.ready ?? 'heavyCharge', { loop: true, speed: 0.6 / seconds });
    this.glint();
    // The word comes the same moment before every blow, however quick the swing that carries it.
    const key = `${anim}/${o.speed ?? 1.2}`, call = seconds - Math.max(0.04, WARNING - (REACH.get(key) ?? 0.15));
    let time = 0, called = false;
    yield* this.windup(seconds, { turn: o.turn ?? 7, pitch: o.pitch, creep: o.creep ?? 1.5, each: (dt) => {
      if ((time += dt) < call || called) return;
      called = true;
      if (this.distTo(this.target) < 6) this.ctx.ui.cue('parry');
    } });
    let landed = false;
    const land = () => { if (landed || !this.alive || this.staggered > 0) return; landed = true; REACH.set(key, this.ctx.time - from); blow(); };
    const from = this.ctx.time;
    this.ctx.audio.sfx('swing', { at: this.pos, pitch: o.pitch ?? 0.9 });
    // Steps in further when the target has backed off, so walking away is not enough but a dodge is.
    this.vel.addScaledVector(this.forward(_a), Math.min(10, (o.step ?? 0) + Math.max(0, this.distTo(this.target) - 1.6) * 4) * this.limp * this.limp);
    this.man.play(anim, { speed: o.speed ?? 1.2, onHit: land });
    // The swing carries the body forward until the blade connects.
    for (let t = 0; t < 0.5 && !landed;) { const dt = yield; t += dt; this.faceTowards(this.target.pos, 2.5, dt); const k = Math.exp(-4 * dt); this.vel.x *= k; this.vel.z *= k; }
    land();
    this.charge = 0;
  }

  protected onStagger() { super.onStagger(); this.act('stagger'); }
  protected onDeath() { super.onDeath(); this.act('death'); }
  protected onHurt(d: Parameters<Creature['onHurt']>[0]) {
    super.onHurt(d);
    if (this.alive && !this.acting && this.staggered <= 0 && d.kind !== 'dot') this.act('hurt');
  }

  protected pose(dt: number, fallen: number) {
    const man = this.man;
    man.setFlash(this.flash * 0.85);
    man.update(dt, { speed: this.alive ? Math.hypot(this.vel.x, this.vel.z) * this.pace : 0, onGround: this.onGround, light: this.light, time: this.ctx.time + this.id });
    if (!this.alive) {
      // Melts: flattens into a pool of ink once it has fallen.
      const melt = ease(fallen, 0.45, 1);
      this.body.scale.set(this.scale * (1 + melt * 0.25), this.scale * Math.max(0.02, 1 - melt), this.scale * (1 + melt * 0.25));
    }
    this.gear(dt, fallen);
  }
  /** Places the extra parts. */
  protected abstract gear(dt: number, fallen: number): void;

  /** Moves a gear joint to a hand, in the gear's own space. */
  protected toHand(bone: THREE.Bone, side: 'L' | 'R') {
    this.man.hand(side, _a);
    bone.parent!.updateWorldMatrix(true, false);
    bone.position.copy(bone.parent!.worldToLocal(_a));
  }
  dispose() { this.man.dispose(); super.dispose(); }
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
