import { SOVEREIGNS, type Ctx, type SovereignId } from '../../core/contract';
import { GARBS, garbSource, REMNANTS } from '../../rpg/garbs';
import { TELLS, bestBlade, foundOn, readyFor, readyText, usedFor } from '../../rpg/guide';
import { hasChain } from '../../combat/chain/chain';
import type { Combat } from '../../combat/combat';
import { ARTS, HONE, LEARN } from '../../combat/arts/table';
import { WEAPONS } from '../../rpg/items';
import { el } from '../dom';
import { costRow } from './items';
import { heraldPages } from './heralds';
import { reactionsPage } from './reactions';
import { binds } from '../../controls/keys';
import { eclipsePage, folkPage } from './folk';

export interface GuidePage { title: string; body: () => HTMLElement[] }
type Row = [keys: string, what: string];

const text = (t: string) => el('p', {}, binds.say(t));
/** Key names here are the default keys; they are shown as the player's own. */
const rows = (list: Row[]) => el('dl', 'moves', ...list.map(([k, v]) => el('div', {}, el('dt', {}, ...k.split(' + ').map((x) => el('kbd', {}, binds.glyph(x)))), el('dd', {}, binds.say(v)))));

/** Every weapon has one art. Only the ones for weapons the player has held are named. */
function artsPage(ctx: Ctx): HTMLElement[] {
  const m = (ctx.combat as Combat).arts.mastery, known = (Object.keys(ARTS) as (keyof typeof ARTS)[]).filter((id) => id === 'gravebrand' || m.of(id) > 0 || ctx.rpg.count(id) > 0);
  return [
    text(`Every weapon has one art of its own. Fight with it and you learn it: every hit, parry and kill made with it in hand counts. At ${LEARN} the art is yours. At ${HONE} it is honed, and comes back sooner.`),
    rows([['Right click + Click', 'Hold guard and click to use the art of the weapon in hand'], ['H', 'The same, from the keyboard'], ['Gem by the rites', 'The held weapon. Grey until its art is learned, with mastery as the thin line under it']]),
    text('One art at a time. After one, every art waits for the same cooldown, so changing weapons does not help. Most arts have the body like a heavy cut. Red Whirl can be dodged out of.'),
    text('An art is made for an opening. On an enemy that is broken, dazed, hobbled or frozen, or just after a parry or a perfect dodge, it hits far harder and says OPENING. Thrown at a Sovereign that is ready for it, it does little, and they shake off what it does sooner.'),
    text('What an art leaves behind counts for reactions, like a rite: its burns, shocks, frost and gravity, and its heavy blows.'),
    el('dl', 'moves', ...known.map((id) => el('div', {}, el('dt', {}, `${ARTS[id].name}`, el('small', {}, ` ${WEAPONS[id].name}`)), el('dd', {}, ARTS[id].text)))),
  ];
}

/** The handbook: everything the lessons said, and everything they had no time for. */
export function guidePages(ctx: Ctx, known: SovereignId[]): { name: string; pages: GuidePage[] }[] {
  const { rpg } = ctx, s = rpg.stats, flask = Math.round(s.maxHp * 0.45);
  return [
    { name: 'Fighting', pages: [
      { title: 'How a fight works', body: () => [
        text('Every enemy has health and balance. Hits, heavy cuts and parries wear the balance down. When it runs out the enemy is broken: it stops, takes more damage, and can be finished with one blow.'),
        text('So the plan is always the same. Dodge or parry what it does, hit it while it recovers, break it, finish it. A Sovereign shows its balance as the thin white line under its health.'),
        text('A Sovereign will not stand still for you. After a long run of cuts (five on Normal, four on Hard) it flares and bursts: dodge out, and it stands open for a moment. Keep cutting instead and the cuts glance off its body. Light cuts barely shake its balance. Parries, heavy cuts and powers break it.'),
        rows([['Click', 'Cut. Four in a row. Each of the first three opens a bleeding wound, and the fourth tears them all open'], ['Hold click', 'Heavy cut. Far more damage and balance, but no dodge or guard until it lands'], ['S + Click', 'Throw a small enemy into the air. Click again to follow'], ['T', 'Lock on, so your cuts and dodges follow one enemy'], ['E', 'Finish a broken enemy. It also heals you a little']]),
      ] },
      { title: 'Light or heavy', body: () => [
        text('Light cuts are quick, and you can dodge out of them at any moment. Click as each cut lands. A click before that is lost and makes the next cut slower, so clicking fast does not cut fast. Clicks in rhythm come out a little quicker, with a bright tick.'),
        text('A heavy cut is a promise. While it charges and swings you walk slowly and cannot dodge or guard. Twin blades and the rapier may still drop the charge with a dodge. A greatsword or a hammer holds you longest.'),
        rows([['Full charge', 'Greatsword, hammer and rapier leave them Dazed: the next attack comes late, or not at all. Katana, spear, scythe and twin blades leave them Hobbled: slow, and unable to lunge or dash'], ['Counter', 'A heavy that lands while they wind up, between the spark and the blow, always dazes and hits harder'], ['Sovereigns', 'Dazed or hobbled for about half as long, then not again for a few seconds']]),
        text('Something that has just got up from being broken will not break again at once. It swings back. Dodge that, or meet it with a heavy.'),
      ] },
      { title: 'Not getting hit', body: () => [
        rows([['Right click', 'Guard. Pressed just as a blow lands it is a parry: no damage, a big hole in their balance, and Dread for you'], ['Shift', 'Tap to dodge. Halfway through, nothing can touch you. Go through the blow, not away from it']]),
        text('PARRY flashes when a blow you can parry is about to land. DODGE flashes for the ones you cannot. Marks on the ground always mean: do not be there.'),
        text('Holding your guard costs stamina, the thin bar. When it is empty your guard breaks. Tap it for each blow instead.'),
      ] },
      { title: 'The grave chain', body: () => [
        text(hasChain(ctx) ? 'Maren’s coffin chain. It bites stone, wood and the dead.' : 'Maren gives you her coffin chain once you have lit a road lantern.'),
        rows([['B', 'Throw it. Tap: you are reeled all the way in, and a ledge throws you over the top'], ['Hold B', 'Swing from where it bit. Let go to fling yourself on with all the speed you had'], ['Space', 'Let go with a jump. Your air jumps come back'], ['B', 'At an enemy: a small one is dragged to you, stunned. A big one, or a Sovereign, drags you to it']]),
        text('The brackets show what a throw would catch. Pale on stone, red round an enemy, wide red round one too heavy to move. A struck-through mark means no.'),
        text('In a Sovereign’s arena the chain stays low and inside the ring. It gets you in close. It does not get you out of the way.'),
        text('The Chain branch of the skills (L) makes it longer and quicker, and adds wall runs, reel strikes and a falling slam.'),
      ] },
      { title: 'Weapon arts', body: () => artsPage(ctx) },
      { title: 'Healing', body: () => [
        rows([['Z', `Drink an Ember Flask. One gives you back ${flask} health, at any time, even mid-fight`]]),
        text('Drink just after you dodge, or while the enemy is still recovering. If you press Z in the middle of a swing, you drink as soon as your hands are free.'),
        text('Resting at a lantern refills every flask. So does dying. When a Sovereign takes a new form, you get one flask back. Finishing moves heal you as well.'),
        text('Out of a fight, wounds close by themselves. Deeper Flask, in the skills, lets you carry more.'),
      ] },
      { title: 'Powers', body: () => [
        text('The red bar is Dread. You gain it by hitting, by parrying, by dodging at the last moment, and by being hit. Rites spend it, so do not save it: a full bar is wasted.'),
        rows([['Q', 'Your first rite. R, F and G hold the others'], ['K', 'Choose which rite goes on which key'], ['X', 'Open your Domain, once you have one']]),
        text('New rites come with levels, and the strongest are taken from Sovereigns.'),
      ] },
      { title: 'Reactions', body: () => reactionsPage(ctx) },
    ] },
    { name: 'Growing stronger', pages: [
      { title: 'What to aim for', body: () => [
        text('In this order, early on:'),
        el('ol', {}, el('li', {}, 'Strengthen the weapon you use, at Maren’s forge. Each + is 15% more damage, and it shows: the blade changes at +3, +6 and +10. Nothing else is worth as much.'), el('li', {}, 'Spend every skill point (L). Health first, then damage.'), el('li', {}, 'Put an enchantment on that weapon at the altar. Echo Cut needs only Spirit Thread and is a good first one.'), el('li', {}, 'Wear three charms. They do nothing in the bag.'), el('li', {}, 'Wear a garb that suits how you fight. Maren can make the first one from wolves.'), el('li', {}, 'Drink a tonic just before a Sovereign.')),
        text('Then go looking for bigger things. Chests hold weapons, charms and garbs. The black sealed ones hold the best, and wake something when you open them. Every dungeon you clear gives a skill point and a Sun Splinter.'),
        text('Farther from the lantern the dead are stronger, and drop more.'),
      ] },
      { title: 'What to wear', body: () => [
        text('You wear one garb at a time. Each has one trick no other has. Pick it in your bag (Tab), under Garb. The mirror shows how it looks before you do. None of them is needed to win, so wear the one that suits how you fight.'),
        el('div', 'stuff', ...GARBS.filter((g) => rpg.garbs.has(g.id) || g.rarity !== 'sovereign' || known.some((s) => REMNANTS[s]?.garb === g.id)).map((g) => el('div', { class: 'thing', data: { rarity: g.rarity } }, el('img', { attr: { src: rpg.icon(g.id), alt: '' } }), el('div', {}, el('h4', {}, g.name, el('small', {}, rpg.wears(g.id) ? ' worn' : rpg.garbs.has(g.id) ? ' yours' : '')), el('p', {}, rpg.garbs.has(g.id) ? g.effect : `${g.effect} ${garbSource(ctx, g.id)}`))))),
        text('Every Sovereign but the last leaves something Maren can turn into a garb. It takes good materials too.'),
      ] },
      { title: 'What to gather', body: () => [
        text('Hollow Iron matters most at the start: every weapon needs it.'),
        el('div', 'stuff', ...[...rpg.items.values()].filter((d) => d.kind === 'material').map((d) => el('div', { class: 'thing', data: { rarity: d.rarity } }, el('img', { attr: { src: rpg.icon(d.id), alt: '' } }), el('div', {}, el('h4', {}, `${d.name}`, el('small', {}, ` ${rpg.count(d.id)}`)), el('p', {}, [usedFor(d.id) && `For ${usedFor(d.id)}.`, foundOn(d.id) && `From ${foundOn(d.id)}.`].filter(Boolean).join(' ')))))),
      ] },
      { title: 'Dying', body: () => [
        text('You wake at the last lantern you rested at, or at your hearth, with full flasks. Everything you carried that can be counted stays where you fell: all your ash and every material. Weapons, garbs, charms, keys, supplies and blocks stay with you.'),
        text('It waits in a red flame, on your compass and your map. Walk into it to take it all back. If you fell into water or off the world, it waits at the last dry ground you stood on.'),
        text(ctx.stakes.rules.graves > 1 ? `On ${ctx.stakes.rules.name} the world keeps ${ctx.stakes.rules.graves} graves for you. Die with that many waiting and the oldest is lost for good.` : `On ${ctx.stakes.rules.name} the world keeps one grave. Die again before you reach it and it is lost for good.`),
        text('Lose to a Sovereign and your grave is left at the arena gate. You wake a short walk back, pick it up on the way in, and try again.'),
        text('What is in a strongbox is never lost. Before a long trip or a hard fight, put what you cannot bear to lose in one at home.'),
      ] },
    ] },
    { name: 'Home', pages: [
      { title: 'A place of your own', body: () => [
        text('You can build anywhere that does not already belong to someone.'),
        rows([['Tab', 'Open your bag. Everything for a home is under Home, in Made by hand'], ['Right click', 'Set down what you hold'], ['Hold click', 'Mine it to take it back. Hold the Gravepick for speed'], ['E', 'Use what you have built']]),
        el('div', 'stuff', ...(['hearth', 'strongbox', 'trophy-stand', 'bedroll', 'workbench'] as const).map((id) => el('div', 'thing', el('img', { attr: { src: rpg.icon(id), alt: '' } }), el('div', {}, el('h4', {}, rpg.items.get(id)!.name), costRow(ctx, rpg.recipes.find((r) => r.id === id)!.needs))))),
        text('The hearth comes first. Rest there to heal, fill your flasks and wake there when you die. It is on your map, and you can walk through the flame between it and any lit lantern. Only one burns at a time.'),
        text('Put strongboxes within 16 blocks of it. Then Maren and Brother Ash can use what is inside, and you can stop carrying it all. Nothing in a strongbox is ever left in a grave.'),
        text('A trophy stand holds one weapon, exactly as it is. It can wait there until you want it.'),
      ] },
      { title: 'Keeping it safe', body: () => {
        const h = rpg.homestead.safety;
        return [
          text('While you are at home, the dead sometimes come for the fire. Never while you are away: nothing is lost while you are gone.'),
          text('How often depends on the hearth. Look at it to see one word, and what would help most.'),
          el('dl', 'moves', ...([['Hidden', 'A raid every few hours, at most'], ['Quiet', 'Now and then'], ['Exposed', 'Often, and more of them'], ['Hunted', 'Expect company']] as const).map(([k, v]) => el('div', {}, el('dt', {}, k), el('dd', {}, v)))),
          ...(h ? [el('p', 'goal', `Yours is ${h.word}.${h.fixes.length ? ` It would be safer with ${h.fixes.join(' and ')}.` : ''}`)] : []),
          text('What they notice: roads, the land far from the Last Lantern, dungeons and arenas nearby. What keeps them off: high ground or water around you, walls on every side, a roof, and lanterns or torches. A door is fine. An open side is not.'),
          text('You hear them first. Vey says where they come from, and red smoke rises there. You have about twenty seconds.'),
          text('They want the fire. They claw through dirt, wood and glass. Stone and brick hold, and they never touch your furniture. Kill them all, or hold out until they give up, and they leave something behind.'),
          text('If they have the fire to themselves for a while, it goes out and they take one stack from a strongbox. Light it again with E. Dying in a raid loses it the same way. Walk away from one and the fire goes out, but they take nothing.'),
        ];
      } },
      folkPage(ctx),
    ] },
    ...(ctx.story.slain.size || ctx.flags.has('tip:eclipse') ? [{ name: 'Nights', pages: [eclipsePage()] }] : []),
    ...(known.length ? [{ name: 'Sovereigns', pages: known.map((id): GuidePage => ({ title: SOVEREIGNS[id].name, body: () => [
      el('p', 'goal', ctx.story.slain.has(id) ? 'Given back to the dark.' : readyFor(ctx, id) ? `You are ready. Level ${rpg.level}, weapon +${bestBlade(ctx)}.` : `A fair fight at ${readyText(id)}. You are level ${rpg.level}, with a +${bestBlade(ctx)}.`),
      ...TELLS[id].map(text)] })) }] : []),
    ...heraldPages(ctx, known),
  ];
}
