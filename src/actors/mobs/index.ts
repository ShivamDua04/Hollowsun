import * as THREE from 'three';
import { Enemy } from '../enemy';
import { registerActor } from '../system';
import { makeHumanoid } from '../../models/humanoid';
import type { Humanoid } from '../../core/contract';

/** STUB: one basic enemy. Owned by the creatures agent. */
class Husk extends Enemy {
  private body: Humanoid = makeHumanoid({ height: 1.8, skin: 0x6b6470, hair: 0x15121a, hairStyle: 'wild', eyes: 0xff2030, outfit: 'rags', primary: 0x2a2530, secondary: 0x1c1920, accent: 0x7a1020 });
  private cool = 1;
  private init = this.root.add(this.body.root);
  protected think(dt: number) {
    this.cool -= dt;
    const t = this.target, d = this.distTo(t), dir = this.dirTo(t, new THREE.Vector3());
    if (!t.alive || d > 22) return this.halt(dt);
    this.faceTowards(t.pos, 6, dt);
    if (d > 1.9) this.walk(dir.x, dir.z, this.stats.speed, dt); else this.halt(dt);
    if (d < 2.2 && this.cool <= 0) {
      this.cool = 1.8;
      this.body.play('slash1', { onHit: () => { if (this.distTo(this.target) < 2.6 && this.alive) this.target.takeDamage({ amount: this.power, element: 'steel', source: this, kind: 'melee', knockback: this.dirTo(this.target).multiplyScalar(5).setY(3) }); } });
    }
  }
  protected animate(dt: number) {
    void this.init;
    this.body.setFlash(this.flash);
    this.body.update(dt, { speed: Math.hypot(this.vel.x, this.vel.z), onGround: this.onGround, light: this.light, time: this.ctx.time });
    if (!this.alive) this.body.root.scale.setScalar(Math.max(0.01, 1 - this.deadFor));
  }
}
registerActor('husk', (ctx, at, o) => new Husk(ctx, 'husk', at, { hp: 40, radius: 0.4, height: 1.8, speed: 3.6, damage: 9, poise: 18, weight: 0.2, xp: 12, ash: 4 }, o));
