// Checks item data, inventory edge cases and the pace of the economy without a browser.
// Run: node src/rpg/rpg.test.mjs            (add --verbose for the full three-hour log)
import { createServer } from 'vite';

const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
const load = (p) => vite.ssrLoadModule(p);
const verbose = process.argv.includes('--verbose');
let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail === '' ? '' : `  ${detail}`}`); if (!ok) failed++; };

try {
  const THREE = await load('three');
  const { Rpg } = await load('/src/rpg/rpg.ts');
  const { createEvents } = await load('/src/core/events.ts');
  const { Stakes } = await load('/src/core/stakes.ts');
  const { validateData } = await load('/src/rpg/validate.ts');
  const { hasArt } = await load('/src/rpg/art/paint.ts');
  const E = await load('/src/rpg/economy.ts'), D = await load('/src/rpg/drops.ts');

  /** A context where every presentation call does nothing. Loot goes straight into the bag. */
  const silent = () => new Proxy({}, { get: (_t, k) => (k === 'then' ? undefined : () => 0) });
  function world(mode = 'story', difficulty = 'normal') {
    const events = createEvents(), toasts = [];
    const ctx = {
      mode, events, stakes: new Stakes({ difficulty }), scene: new THREE.Scene(), time: 0, lightAt: (_p, out) => out.setScalar(1), flags: new Set(), interactables: new Map(), settings: { distance: 12 },
      player: { pos: new THREE.Vector3(0, 60, 0), vel: new THREE.Vector3(), yaw: 0, airJumps: 1, onGround: true },
      world: { loaded: () => [], isSolid: () => false, gen: { structures: { markersIn: () => [] } } },
      actors: { list: [], hostiles: () => [], damageArea: () => [], kinds: () => [], spawn: () => null },
      ui: { toast: (t) => toasts.push(t), subtitle() {}, banner() {}, open() {} },
      audio: silent(), fx: silent(), cam: silent(), hero: silent(), post: silent(),
      sites: () => [], save() {}, respawnAt() {}, hitstop() {}, slowmo() {},
    };
    ctx.combat = { hp: 100, dread: 50, busy: false, dead: false, inCombat: false, get maxHp() { return ctx.rpg.stats.maxHp; }, get maxDread() { return ctx.rpg.stats.maxDread; }, heal(n) { this.hp = Math.min(this.maxHp, this.hp + n); }, freeze() {}, actor: { team: 'player' } };
    const rpg = (ctx.rpg = new Rpg(ctx));
    rpg.pickups.item = (id, n) => { rpg.collect(id, n); };
    rpg.pickups.ash = (n) => { rpg.ash += n; };
    return { ctx, rpg, toasts, events };
  }
  const kill = (w, kind, tier = 1) => w.events.emit('kill', { byPlayer: true, info: {}, actor: { kind, tier, pos: new THREE.Vector3(), height: 1.8, hasStatus: () => false } });

  // --- Data ---
  const problems = validateData();
  check('item data is valid', problems.length === 0, problems.join('\n      '));
  {
    const { rpg } = world(), kinds = {};
    for (const i of rpg.items.values()) kinds[i.kind] = (kinds[i.kind] ?? 0) + 1;
    check('enough content', kinds.weapon === 11 && kinds.charm >= 14 && kinds.garb === 9 && rpg.recipes.length >= 45 && rpg.enchants.length >= 12 && rpg.skills.length >= 24, JSON.stringify({ ...kinds, recipes: rpg.recipes.length, enchants: rpg.enchants.length, skills: rpg.skills.length }));
    const bare = [...rpg.items.values()].filter((i) => i.kind !== 'block' && !hasArt(i.id)).map((i) => i.id);
    check('every item has an icon', !bare.length, bare.join());
    check('all seven elements can be enchanted', new Set(rpg.enchants.map((e) => e.element)).size === 7);
  }

  // --- Inventory ---
  {
    const { rpg, toasts } = world();
    check('story start', rpg.slots[0].id === 'gravebrand' && rpg.slots[1].id === 'gravepick' && rpg.count('ember-flask') === 3);
    rpg.give('cinder', 2000); rpg.take('cinder', 0);
    check('stacks split at 999', rpg.count('cinder') === 2000 && rpg.slots.filter((s) => s?.id === 'cinder').length === 3);
    check('take spans stacks', rpg.take('cinder', 1950) && rpg.count('cinder') === 50);
    check('take is all or nothing', !rpg.take('cinder', 51) && rpg.count('cinder') === 50);
    rpg.give('nonsense', 3); rpg.give('cinder', -5); rpg.give('cinder', NaN);
    check('bad gives are ignored', rpg.count('nonsense') === 0 && rpg.count('cinder') === 50);
    const before = rpg.count('ember-flask'), flask = rpg.slots.findIndex((s) => s?.id === 'ember-flask');
    rpg.ctx.combat.hp = 10;
    for (let i = 0; i < 3; i++) { rpg.ctx.combat.hp = 10; rpg.use(flask); }
    check('empty flasks keep their slot', before === 3 && rpg.count('ember-flask') === 0 && rpg.slots[flask]?.id === 'ember-flask' && !rpg.use(flask));
    rpg.rest({ id: 'x', x: 0, z: 0, tier: 1 });
    check('resting refills flasks and heals', rpg.count('ember-flask') === rpg.flaskMax && rpg.ctx.combat.hp === rpg.stats.maxHp);
    const from = rpg.slots.findIndex((s) => s?.id === 'cinder'), to = rpg.slots.indexOf(null);
    rpg.move(from, to); check('move to empty', rpg.slots[to]?.id === 'cinder' && rpg.slots[from] === null);
    rpg.move(to, 0); check('swap', rpg.slots[0].id === 'cinder' && rpg.slots[to].id === 'gravebrand');
    rpg.move(0, to); rpg.move(99, 0); rpg.move(0, -4); rpg.move(5, 5);
    check('bad moves do nothing', rpg.slots.length === 36 && rpg.slots[0].id === 'gravebrand');
    rpg.slots[20] = { id: 'cinder', count: 600 }; rpg.slots[21] = { id: 'cinder', count: 600 };
    rpg.move(20, 21); check('merge overflows back', rpg.slots[21].count === 999 && rpg.slots[20].count === 201);
    const total = rpg.count('cinder'); rpg.sort(); check('sort keeps everything', rpg.count('cinder') === total && rpg.slots.length === 36);
    // Building from a hotbar stack that runs out pulls in the next one.
    rpg.slots[3] = { id: 'block:77', count: 1 }; rpg.slots[30] = { id: 'block:77', count: 40 }; rpg.selected = 3;
    rpg.take('block:77'); check('hotbar stack refills from the bag', rpg.slots[3]?.count === 40 && !rpg.slots[30]);

    for (let i = 0; i < 36; i++) if (!rpg.slots[i]) rpg.slots[i] = { id: 'gravepick', count: 1 };
    let spilled = null; rpg.pickups.item = (id, n) => { spilled = [id, n]; };
    const events = []; rpg.ctx.events.on('itemGained', (e) => events.push(e));
    rpg.give('fox-coin'); check('full bag spills instead of losing', String(spilled) === 'fox-coin,1' && !events.length && toasts.some((t) => t.includes('full')));
    const room = rpg.slots.reduce((n, s) => n + (s?.id === 'cinder' ? 999 - s.count : 0), 0);
    rpg.give('cinder', room + 7); check('partial fit spills the rest', String(spilled) === 'cinder,7', String(spilled));
  }
  {
    const { rpg } = world();
    rpg.give('paper-heart'); rpg.give('glass-oath');
    const at = (id) => rpg.slots.findIndex((s) => s?.id === id), hp = rpg.stats.maxHp;
    rpg.equipCharm(at('paper-heart'), 0); check('charm raises health', rpg.stats.maxHp === hp + 25 && rpg.count('paper-heart') === 0);
    rpg.give('paper-heart'); rpg.equipCharm(at('paper-heart'), 1); check('no duplicate charms', !rpg.charms[1]);
    rpg.equipCharm(0, 1); check('weapons are not charms', !rpg.charms[1] && rpg.slots[0].id === 'gravebrand');
    rpg.equipCharm(at('glass-oath'), 0); check('swap charms', rpg.charms[0].id === 'glass-oath' && rpg.count('paper-heart') === 2 && rpg.stats.attack > 1.4);
    rpg.equipCharm(-1, 0); check('take charm off', !rpg.charms[0] && rpg.count('glass-oath') === 1);
  }

  // --- Garbs ---
  {
    const w = world(), { rpg, events } = w, at = (id) => rpg.slots.findIndex((s) => s?.id === id);
    check('starts in the burial coat', rpg.garb === 'grave-coat' && rpg.wears('grave-coat') && rpg.garbs.size === 1);
    check('nobody wears what they do not own', !rpg.equipGarb('empty-robe') && !rpg.equipGarb('gravebrand') && rpg.garb === 'grave-coat');
    for (const [id, n] of [['beast-sinew', 7], ['spirit-thread', 4], ['bone-shard', 6]]) rpg.give(id, n);
    const speed = rpg.stats.speed, filled = rpg.slots.filter(Boolean).length;
    check('Maren makes the pelt from the start', rpg.craft('wolf-pelt') && rpg.count('beast-sinew') === 0 && rpg.garbs.has('wolf-pelt') && !rpg.craft('wolf-pelt'));
    check('garbs take no room in the bag', rpg.slots.filter(Boolean).length === filled - 3 && at('wolf-pelt') === -1);
    check('wearing changes the numbers', rpg.equipGarb('wolf-pelt') && rpg.garb === 'wolf-pelt' && Math.abs(rpg.stats.speed - speed - 0.05) < 1e-9);
    check('sovereign garbs are locked', !rpg.craft('crimson-haori'));
    events.emit('sovereignSlain', { id: 'kagerou' });
    rpg.give('spirit-thread', 8); rpg.give('bone-shard', 12);
    check('a remnant becomes a garb', rpg.count('haori-scrap') === 1 && rpg.salvageValue(at('haori-scrap')) === -1 && rpg.craft('crimson-haori') && rpg.count('haori-scrap') === 0 && rpg.equipGarb('crimson-haori'));
    events.emit('dungeonCleared', { site: { id: 'd1', tier: 1 } }); const ash = rpg.ash; rpg.give('penitent-plate');
    check('the first dungeon gives the plate, a second one is ash', rpg.garbs.has('penitent-plate') && rpg.ash > ash);
    const other = world().rpg; other.restore(structuredClone(rpg.serialize()));
    check('the garb is saved', other.garb === 'crimson-haori' && other.garbs.size === 4 && other.count('haori-scrap') === 0 && JSON.stringify(other.stats) === JSON.stringify(rpg.stats));
    const old = structuredClone(rpg.serialize()); delete old.garb; delete old.garbs; old.seen = []; old.slots = [{ id: 'gravebrand', count: 1 }]; old.slain = ['kagerou', 'raijuna', 'vey'];
    const back = world().rpg; back.restore(old);
    check('older saves wear the coat and get what they were owed', back.garb === 'grave-coat' && back.count('haori-scrap') === 1 && back.count('veil-train') === 1 && back.slots.filter(Boolean).length === 3);
    const again = world().rpg; again.restore(structuredClone(back.serialize())); check('and only once', again.count('haori-scrap') === 1);
    other.restore({ ...old, garb: 'gravebrand', garbs: ['gravebrand', 'garb-from-the-future'] }); check('nonsense is not worn', other.garb === 'grave-coat' && other.garbs.size === 1);
    let chests = 0; const lucky = world().rpg; while (!lucky.count('crow-mantle') && chests < 400) { lucky.openChest('common', 1, lucky.ctx.player.pos); chests++; }
    check('chests hold the mantle', chests < 90, `${chests} plain chests`);
  }

  {
    const { rpg } = world();
    check('last weapon cannot be salvaged', !rpg.salvage(0) && rpg.slots[0].id === 'gravebrand');
    rpg.give('fox-coin'); const i = rpg.slots.findIndex((s) => s?.id === 'fox-coin'); rpg.move(i, -1);
    check('salvage pays ash', rpg.ash > 0 && !rpg.slots[i]);
    for (let k = 0; k < 36; k++) rpg.slots[k] ??= { id: 'block:3', count: 1 };
    rpg.ctx.events.emit('sovereignSlain', { id: 'goroth' });
    check('a sovereign weapon always finds room', rpg.count('furnacemaul') === 1);
  }

  // --- Crafting, forging, enchanting ---
  {
    const { rpg } = world(), slot = 0;
    check('cannot craft from nothing', !rpg.craft('twinfangs') && rpg.count('twinfangs') === 0);
    rpg.give('block:58', 2); check('crafting pays and gives', rpg.craft('dark_planks') && rpg.count('block:58') === 1);
    check('locked recipes stay locked', !rpg.canCraft(rpg.recipes.find((r) => r.id === 'thousandth-petal')) && !rpg.craft('thousandth-petal') && !rpg.craft('nope'));
    check('enchant needs payment', !rpg.enchant(slot, 'keen'));
    rpg.ash = 1e6; for (const id of ['hollow-iron', 'bone-shard', 'blood-amber', 'sun-splinter', 'spirit-thread', 'ember-core']) rpg.give(id, 99); rpg.give('sun-shard');
    const attack = rpg.stats.attack, damage = rpg.weaponDamage(slot);
    check('enchant', rpg.enchant(slot, 'keen') && rpg.slots[0].enchants[0].level === 1 && rpg.stats.critChance > 0.08);
    check('slot limit by rarity', !rpg.enchant(slot, 'echo') && rpg.enchant(slot, 'keen') && rpg.slots[0].enchants[0].level === 2);
    for (let i = 0; i < 12; i++) rpg.upgradeWeapon(slot);
    check('forge to +10 and no further', rpg.slots[0].level === 10 && !rpg.upgradeWeapon(slot) && rpg.weaponDamage(slot) === damage * 2.5, `${damage} to ${rpg.weaponDamage(slot)} damage`);
    check('forge levels are not counted twice', rpg.stats.attack === attack);
    check('+5 opens a slot', rpg.enchant(slot, 'echo'));
    check('blocks cannot be forged', !rpg.upgradeWeapon(3) && !rpg.enchant(3, 'keen') && rpg.enchantCost(3, 'keen') === 0);
    rpg.give('twinfangs'); const t = rpg.slots.findIndex((s) => s?.id === 'twinfangs');
    check('known levels are cheaper', rpg.upgradeCost(t).ash < E.upgradeAsh(0) && rpg.upgradeCost(t).needs.length === 1);
  }

  // --- Skills, death, saving ---
  {
    const w = world(), { rpg } = w;
    rpg.update(0.016);
    check('skills need points and parents', !rpg.learnSkill('blade-edge') && rpg.skillPoints === 0);
    rpg.addXp(2000); const p = rpg.skillPoints;
    check('levels give points', rpg.level > 5 && p === rpg.level - 1, `level ${rpg.level}`);
    check('tree order', !rpg.learnSkill('blade-opening') && rpg.learnSkill('blade-edge') && rpg.learnSkill('blade-opening') && rpg.skillPoints === p - 3);
    rpg.ash = 501; rpg.give('hollow-iron', 7); w.events.emit('playerDeath', {});
    check('death leaves all ash and materials in a grave', rpg.ash === 0 && rpg.count('hollow-iron') === 0 && rpg.count('ember-flask') === 3 && rpg.graves.length === 1);
    rpg.ctx.combat.dead = false; rpg.update(0.016); check('and it can be taken back', rpg.ash === 501 && rpg.count('hollow-iron') === 7 && !rpg.graves.length);
    w.events.emit('sovereignSlain', { id: 'kagerou' }); w.events.emit('sovereignSlain', { id: 'kagerou' });
    check('sovereign rewards once', rpg.count('thousandcuts') === 1 && rpg.count('sun-shard') === 1 && rpg.count('cracked-mask') === 1);
    rpg.enchant(0, 'keen'); rpg.slots[0].level = 4; rpg.slots[9 + 20] = { id: 'item-from-the-future', count: 2 }; rpg.update(1);
    const data = structuredClone(rpg.serialize()), other = world().rpg;
    data.newerField = 1; data.ranks['skill-from-the-future'] = 3;
    other.restore(data);
    check('save and restore', other.level === rpg.level && other.ash === rpg.ash && other.slots[0].level === 4 && other.rank('blade-opening') === 1 && other.count('thousandcuts') === 1 && JSON.stringify(other.stats) === JSON.stringify(rpg.stats));
    check('unknown items survive a round trip', !other.slots[29] && other.serialize().unknown[0]?.id === 'item-from-the-future');
    const old = world().rpg; old.restore({ slots: [{ id: 'gravebrand', count: 1 }], selected: 0, level: 3, xp: 10, ash: 44 });
    check('older saves load', old.level === 3 && old.ash === 44 && old.skillPoints === 2 && old.slots.length === 36);
    old.restore(undefined); check('empty saves load', old.level === 1);
    const b = world('builder').rpg;
    check('builder has everything', b.craft('nameless-crown') && b.enchant(0, 'echo') && b.upgradeWeapon(0) && b.learnSkill('blade-edge') && b.ash === 0);
  }

  // --- Luck ---
  {
    const never = new D.Luck(() => 0.999999); let worst = 0;
    for (const [kind, f] of Object.entries(D.FOES)) for (const d of f.drops) if (d.chance >= 0.1) { let n = 1; while (!never.hit(`${kind}/${d.id}`, d.chance)) n++; worst = Math.max(worst, n - Math.ceil(2.5 / d.chance)); }
    check('the unluckiest player still gets drops', worst <= 0);
    const w = world(), id = 63;
    w.events.emit('blockPlaced', { id, x: 1, y: 1, z: 1 });
    let extra = 0; for (let i = 0; i < 200; i++) { w.events.emit('blockPlaced', { id, x: 1, y: 1, z: 1 }); w.events.emit('blockBroken', { id, x: 1, y: 1, z: 1 }); extra += w.rpg.count('ember-core'); }
    check('placing and mining ember rock is not a farm', extra === 0);
  }

  // --- Pacing: a typical three hours ---
  const runs = Array.from({ length: verbose ? 1 : 12 }, () => simulate(world(), kill, E));
  const mean = (f) => runs.reduce((a, r) => a + f(r), 0) / runs.length;
  const worstGap = Math.max(...runs.map((r) => r.gap));
  check('something new every ten minutes', mean((r) => r.gap) <= 10.5 && worstGap <= 14, `longest wait ${mean((r) => r.gap).toFixed(1)} min on average, ${worstGap} in the worst run`);
  check('level after three hours', mean((r) => r.level) > 20 && mean((r) => r.level) < 36, mean((r) => r.level).toFixed(1));
  check('main weapon after three hours', mean((r) => r.weapon) >= 7 && mean((r) => r.weapon) <= 10, `+${mean((r) => r.weapon).toFixed(1)}`);
  check('garbs are spread over the run', mean((r) => r.garbs.filter((m) => m <= 60).length) <= 4.5 && mean((r) => r.garbs.length) >= 6, runs[0].garbs.join());
  check('ash is spent, not hoarded', mean((r) => r.left) < mean((r) => r.earned) * 0.3, `${mean((r) => r.earned).toFixed(0)} earned, ${mean((r) => r.left).toFixed(0)} left`);
  // This player crafts every charm the moment it is affordable, so it marks the fastest a collection can fill up.
  const half = (r) => r.charmAt.filter((m) => m <= 60).length;
  check('charms are spread over the run', mean(half) >= 5 && mean(half) <= 15 && Math.min(...runs.map((r) => r.charmAt.at(-1))) > 130, `${mean(half).toFixed(1)} after an hour, ${mean((r) => r.charmAt.length).toFixed(1)} after three, last one at ${mean((r) => r.charmAt.at(-1)).toFixed(0)} min`);
  console.log('      at minute     ' + [15, 30, 60, 90, 120, 150, 180].map((m) => String(m).padStart(6)).join(''));
  for (const k of ['level', 'weapon', 'attack', 'income']) console.log(`      ${k.padEnd(13)} ` + [15, 30, 60, 90, 120, 150, 180].map((m) => mean((r) => r.log[m][k]).toFixed(k === 'attack' ? 2 : 0).padStart(6)).join(''));
} catch (e) { check('run completed', false, e.stack); }
await vite.close();
process.exit(failed ? 1 : 0);

/** Plays 180 minutes: roaming, a chest every few minutes, a dungeon every half hour, five Sovereigns. */
function simulate(w, kill, E) {
  const { rpg, events } = w, sovereigns = { 28: 'kagerou', 62: 'raijuna', 98: 'goroth', 134: 'shiora', 168: 'nihil' };
  const heralds = { 52: ['ukon', 'drummers-knot'], 88: ['tetsubin', 'kettle-lid'], 124: ['suzu', 'second-voice'], 158: ['enso', 'falling-circle'], 177: ['borrowed', 'borrowed-button'] };
  const mobs = [['husk', 'husk', 'mawling', 'wailer'], ['husk', 'mawling', 'wailer', 'stalker', 'mournwolf'], ['husk', 'stalker', 'wailer', 'paperwitch', 'mournwolf'], ['stalker', 'paperwitch', 'wailer', 'mawling', 'boneknight'], ['stalker', 'paperwitch', 'boneknight', 'gravewarden', 'mawling']];
  const news = [], charmAt = [], garbs = [], log = {};
  let earned = 0, last = 0, minute = 0;
  const fresh = (what) => { news.push([minute, what]); if (process.argv.includes('--verbose')) console.log(`      ${String(minute).padStart(3)} min  ${what}`); };
  events.on('levelUp', (e) => { fresh(`level ${e.level}`); });
  const owned = new Set();
  const look = () => { for (const s of [...rpg.slots, ...rpg.charms, ...[...rpg.garbs].map((id) => ({ id }))]) { const k = s && rpg.items.get(s.id).kind; if ((k === 'weapon' || k === 'charm' || k === 'garb' || k === 'consumable') && !owned.has(s.id)) { owned.add(s.id); if (k === 'charm') charmAt.push(minute); if (k === 'garb' && minute) garbs.push(minute); if (minute) fresh(rpg.items.get(s.id).name); } } };
  look();
  const order = [...rpg.skills].sort(() => Math.random() - 0.5);
  for (minute = 1; minute <= 180; minute++) {
    const tier = Math.min(5, 1 + Object.keys(sovereigns).filter((m) => m <= minute).length), before = rpg.ash;
    // Half the time goes to building, talking, travelling and dying.
    const kills = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < kills; i++) { const list = mobs[tier - 1]; kill(w, list[Math.floor(Math.random() * list.length)], tier); }
    if (minute % 9 === 0) kill(w, minute % 18 ? 'gravewarden' : 'boneknight', tier);
    if (minute % 5 === 0) rpg.openChest(minute % 25 === 0 ? 'cursed' : minute % 15 === 0 ? 'rare' : 'common', tier, w.ctx.player.pos);
    if (minute % 6 === 0) { rpg.give('hollow-iron', 6, true); rpg.give('block:71', 2, true); }
    if (minute % 32 === 20) { kill(w, ['dirgebearer', 'ironpilgrim', 'manyhands'][Math.floor(minute / 32) % 3], tier); events.emit('dungeonCleared', { site: { id: `d${minute}`, tier } }); }
    if (sovereigns[minute]) events.emit('sovereignSlain', { id: sovereigns[minute] });
    // A Herald on each road, a while before its Sovereign. It leaves its charm.
    if (heralds[minute]) { kill(w, `herald-${heralds[minute][0]}`, tier); rpg.give(heralds[minute][1]); }
    earned += rpg.ash - before;
    look();

    // Back at the sanctuary every few minutes: skills, forge, altar, workbench.
    for (const s of order) while (rpg.skillPoints >= s.cost(0) && rpg.rank(s.id) < s.max && (!s.needs || rpg.rank(s.needs))) rpg.learnSkill(s.id);
    if (minute % 6 === 0) {
      const worth = (i) => { const s = rpg.slots[i], d = s && rpg.items.get(s.id).weapon; return d ? d.damage * Math.sqrt(d.speed) * E.weaponPower(s.level ?? 0) : 0; };
      const best = () => rpg.slots.reduce((b, _s, i) => (worth(i) > worth(b) ? i : b), 0);
      const main = best(); if (main) { rpg.move(main, 0); fresh(`now wielding ${rpg.items.get(rpg.slots[0].id).name}`); }
      rpg.selected = 0;
      const pays = (ash, needs) => rpg.ash >= ash && needs.every((n) => rpg.count(n.id) >= n.count);
      for (const e of rpg.enchants) { const lvl = rpg.slots[0].enchants?.find((x) => x.id === e.id)?.level ?? 0, full = !lvl && (rpg.slots[0].enchants?.length ?? 0) >= rpg.enchantSlots(0); if (!full && lvl < e.maxLevel && pays(rpg.enchantCost(0, e.id), rpg.enchantNeeds(0, e.id)) && rpg.enchant(0, e.id)) { fresh(`${e.name} ${lvl + 1}`); break; } }
      for (let i = 0; i < 2; i++) { const c = rpg.upgradeCost(0); if ((rpg.slots[0].level ?? 0) < 10 && pays(c.ash, c.needs) && rpg.upgradeWeapon(0)) fresh(`${rpg.slots[0].id} +${rpg.slots[0].level}`); }
      for (const r of rpg.recipes) { const d = rpg.items.get(r.out.id); if ((d.kind === 'charm' || d.kind === 'weapon' || d.kind === 'garb') && !owned.has(r.out.id) && rpg.canCraft(r) && rpg.craft(r.id)) { look(); break; } }
      for (const s of rpg.slots) if (s && rpg.items.get(s.id).kind === 'consumable' && s.id !== 'ember-flask' && s.count > 1) rpg.take(s.id, 1);
      rpg.slots.forEach((s, i) => { const d = s && rpg.items.get(s.id); if (i && d?.weapon && d.rarity !== 'sovereign') rpg.salvage(i); });
      const spare = () => rpg.slots.filter((s) => !s).length;
      rpg.charms.forEach((c, i) => { if (!c) { const k = rpg.slots.findIndex((s) => s && rpg.items.get(s.id).kind === 'charm'); if (k >= 0) rpg.equipCharm(k, i); } });
      for (let i = 9; i < 36 && spare() < 8; i++) { const s = rpg.slots[i], d = s && rpg.items.get(s.id); if (d?.kind === 'charm' || d?.id === 'headstone-chip') rpg.salvage(i); }
      rpg.sort();
    }
    if ([15, 30, 60, 90, 120, 150, 180].includes(minute)) { log[minute] = { level: rpg.level, weapon: rpg.slots[0].level ?? 0, attack: rpg.stats.attack * E.weaponPower(rpg.slots[0].level ?? 0), income: earned - last }; last = earned; }
  }
  const at = [0, ...news.map((n) => n[0]), 180];
  return { gap: Math.max(...at.slice(1).map((t, i) => t - at[i])), level: rpg.level, weapon: rpg.slots[0].level ?? 0, earned, left: rpg.ash, charmAt, garbs, log };
}
