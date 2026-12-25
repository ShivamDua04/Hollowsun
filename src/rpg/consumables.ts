import * as THREE from 'three';
import type { Ctx, Rarity } from '../core/contract';
import { host } from './host';
import type { PartialMods } from './mods';

export const FLASK = 'ember-flask';

export interface ConsumableDef { id: string; name: string; rarity: Rarity; stack: number; text: string; use: (ctx: Ctx) => boolean }

const refuse = (ctx: Ctx, why: string) => { ctx.ui.toast(why); ctx.audio.sfx('denied'); return false; };
const drink = (ctx: Ctx, color: number) => {
  ctx.hero.play('drink');
  const at = ctx.player.pos.clone().setY(ctx.player.pos.y + 1.1);
  ctx.fx.burst(at, { color, count: 26, speed: 2.4, size: 0.09, seconds: 0.8, gravity: -3 });
  ctx.fx.light(at, { color, intensity: 2, radius: 5, seconds: 0.6 });
};
const tonic = (id: string, name: string, color: number, seconds: number, mods: PartialMods) => (ctx: Ctx) => {
  drink(ctx, color);
  host(ctx).buff(id, mods, seconds);
  ctx.audio.sfx('heal', { pitch: 0.8 });
  ctx.ui.toast(`${name}: ${seconds} seconds`);
  return true;
};
const _o = new THREE.Vector3(), _d = new THREE.Vector3();

export const CONSUMABLES: ConsumableDef[] = [
  { id: FLASK, name: 'Ember Flask', rarity: 'rare', stack: 9,
    text: 'A mouthful of yesterday’s sun. Restores 45% of your health. Lanterns refill it.',
    use(ctx) {
      const c = ctx.combat;
      if (c.busy) return false;
      if (c.hp >= c.maxHp) return refuse(ctx, 'You are not hurt.');
      drink(ctx, 0xff8a2a);
      c.heal(Math.round(c.maxHp * 0.45 * host(ctx).flaskPower));
      ctx.audio.sfx('heal');
      return true;
    } },
  { id: 'dread-vial', name: 'Dread Vial', rarity: 'rare', stack: 10,
    text: 'Bottled at the exact moment someone looked behind them. Restores 60 Dread.',
    use(ctx) {
      const c = ctx.combat;
      if (c.dread >= c.maxDread) return refuse(ctx, 'Your Dread is already full.');
      drink(ctx, 0x8a2bff);
      c.dread = Math.min(c.maxDread, c.dread + 60);
      ctx.audio.sfx('charge', { pitch: 1.2 });
      return true;
    } },
  { id: 'crimson-tonic', name: 'Crimson Tonic', rarity: 'common', stack: 10, text: 'Tastes like winning an argument. +25% weapon damage for 60 seconds.',
    use: tonic('crimson-tonic', 'Crimson Tonic', 0xff2e3c, 60, { attack: 0.25 }) },
  { id: 'gravesalt', name: 'Gravesalt', rarity: 'common', stack: 10, text: 'Rub it in before the wound, for once. +30% defence for 75 seconds.',
    use: tonic('gravesalt', 'Gravesalt', 0xe8e4da, 75, { defense: 0.3 }) },
  { id: 'storm-tea', name: 'Storm Tea', rarity: 'common', stack: 10, text: 'Steep until it bites. +15% speed and +40 stamina for 90 seconds.',
    use: tonic('storm-tea', 'Storm Tea', 0x6fb7ff, 90, { speed: 0.15, maxStamina: 40 }) },
  { id: 'seers-ink', name: 'Seer’s Ink', rarity: 'rare', stack: 10, text: 'One drop in each eye. You will see where they come apart. +20% critical chance for 45 seconds.',
    use: tonic('seers-ink', 'Seer’s Ink', 0x9a4dff, 45, { critChance: 0.2 }) },
  { id: 'cinder-pot', name: 'Cinder Pot', rarity: 'common', stack: 20, text: 'Maren calls it a housewarming gift. Throw it at a house.',
    use(ctx) {
      if (ctx.combat.busy) return false;
      ctx.combat.aim(_o, _d);
      ctx.hero.play('castPoint', { speed: 1.6 });
      ctx.audio.sfx('swing', { pitch: 0.8 });
      const mesh = new THREE.Mesh(potGeometry, potMaterial);
      ctx.actors.shoot({
        pos: _o.clone().addScaledVector(_d, 0.8), vel: _d.clone().multiplyScalar(19).setY(_d.y * 19 + 4), radius: 0.3, life: 4, gravity: 18, team: 'player', mesh,
        damage: { amount: 12, element: 'ember', source: ctx.combat.actor, kind: 'projectile', poise: 15 },
        onHit(p) {
          ctx.fx.explosion(p.pos, { color: 0xff7a1f, radius: 3.4 });
          ctx.fx.light(p.pos, { color: 0xff7a1f, intensity: 5, radius: 11, seconds: 0.5 });
          ctx.audio.sfx('explosion', { at: p.pos }); ctx.cam.shake(0.35, 0.3);
          ctx.crater(p.pos, 1.9);
          ctx.actors.damageArea('player', p.pos, 3.4, { amount: 46 * ctx.rpg.stats.rite, element: 'ember', source: ctx.combat.actor, kind: 'projectile', poise: 40, status: { kind: 'burn', seconds: 4, power: 4 } }, true);
        },
      });
      return true;
    } },
  { id: 'frost-bell', name: 'Frost Bell', rarity: 'rare', stack: 10, text: 'One note, and everyone holds still for it. Freezes nearby enemies for 2.5 seconds.',
    use(ctx) {
      const at = ctx.player.pos;
      ctx.hero.play('castSign');
      ctx.audio.sfx('bell', { pitch: 1.4 }); ctx.audio.sfx('ice');
      ctx.fx.ring(at, { color: 0xa8f0ff, radius: 7, seconds: 0.6 });
      ctx.actors.damageArea('player', at, 7, { amount: 10 * ctx.rpg.stats.rite, element: 'frost', source: ctx.combat.actor, kind: 'rite', poise: 25, status: { kind: 'frozen', seconds: 2.5 } });
      return true;
    } },
  { id: 'homeward-candle', name: 'Homeward Candle', rarity: 'common', stack: 10, text: 'Light it and close your eyes. Returns you to the last lantern you rested at.',
    use(ctx) {
      if (ctx.combat.inCombat) return refuse(ctx, 'Something is watching. The wick will not take.');
      const { home } = host(ctx);
      if (!home) return refuse(ctx, 'No lantern knows your name yet.');
      ctx.post.flash(0xffb060, 0.9, 0.7);
      ctx.audio.sfx('shrine');
      ctx.player.pos.copy(home);
      ctx.player.vel.set(0, 0, 0);
      return true;
    } },
  { id: 'ash-urn', name: 'Urn of Ash', rarity: 'rare', stack: 20, text: 'Somebody saved this. Break it for 150 ash.',
    use(ctx) {
      ctx.rpg.ash += 150;
      ctx.audio.sfx('shatter', { volume: 0.5 }); ctx.audio.sfx('coin');
      ctx.fx.burst(ctx.player.pos.clone().setY(ctx.player.pos.y + 1), { color: 0xffd9a0, count: 30, speed: 3, size: 0.07, seconds: 0.9 });
      return true;
    } },
];

const potGeometry = new THREE.IcosahedronGeometry(0.17, 1);
const potMaterial = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.1, 0.25) });
