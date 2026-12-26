import test from 'node:test';
import assert from 'node:assert/strict';
import { Player } from '../src/core/game/player.ts';
import { Weapon } from '../src/core/game/weapon.ts';
import { getTargetArray } from '../src/core/game/target.ts';
import { Encounter } from '../src/core/game/encounter.ts';
import { Effect } from '../src/core/game/effect.ts';
import { Spell } from '../src/core/game/spell.ts';
import { Simulation } from '../src/core/simulation.ts';
import { SimulationWorkers } from '../src/core/simulation-workers.ts';
import { CreatureType, WeaponType, ClassMask, EffectType, WorkerEvent, AuraType } from '../src/core/shared/enums.ts';
import items from '../src/modules/items.ts';
import settings from '../src/modules/warrior/settings.ts';
import { getSetting } from '../src/core/shared/utils.ts';

function data(overrides = {}) {
	const settingsCopy = structuredClone(settings);
	for (const [key, value] of Object.entries(overrides)) getSetting(settingsCopy, key).value = value;
	return { classid: ClassMask.Warrior, settings: settingsCopy, items: {}, enchants: {}, talents: [], actions: [], abilities: [], buffs: {} };
}
function build(d) {
	const player = new Player(d);
	return new Simulation(new Encounter(d), getTargetArray(d, player), player);
}
function equip(id, slot) {
	return { ...items[slot].find(item => item.id === id), selected: true };
}
test('Wyrmhide adds exactly 18 AP only against Dragonkin, including mixed targets', () => {
	const d = data({ targettype1: CreatureType.Dragonkin, targetenabled2: 'yes', targettype2: CreatureType.Undead });
	d.items = { shoulder: [equip(12082, 'shoulder')], mainhand: [equip(17705, 'mainhand')] };
	const sim = build(d);
	assert.equal(sim.player.base_stats.melee_ap_vs[CreatureType.Dragonkin], 18);
	assert.equal(sim.getMeleeAP(sim.targets[0]) - sim.getMeleeAP(sim.targets[1]), 18 * sim.final_stats.melee_ap_mod);
	assert.equal(sim.getMeleeAP(sim.targets[1]), sim.final_stats.melee_ap);
	assert.equal(sim.getMeleeAP(), sim.final_stats.melee_ap);
	const weapon = new Weapon({ speed: 2, mindmg: 40, maxdmg: 40, subclassId: WeaponType.Sword1H }, false, false, {});
	const diff = weapon.getDamage(sim, sim.targets[0]) - weapon.getDamage(sim, sim.targets[1]);
	assert.ok(Math.abs(diff - 18 * sim.final_stats.melee_ap_mod / 14 * 2 * sim.final_stats.dmg_done_mod[1]) < 0.00001);
	const effect = new Effect({ effectType: EffectType.SchoolDamage, basePointsF: 0 });
	const spell = new Spell({ id: 1, schoolMask: 1 });
	const action = { bonus_ap_perc: 35, flatModifier: 0, pctModifier: 1 };
	assert.ok(Math.abs(effect.getValue(sim.player, spell, sim, action, undefined, sim.targets[0]) - effect.getValue(sim.player, spell, sim, action, undefined, sim.targets[1]) - 18 * sim.final_stats.melee_ap_mod * 0.35) < 0.00001);
});
test('conditional aura mask applies to matched targets and is removed correctly', () => {
	const d = data({ targettype1: CreatureType.Dragonkin });
	const sim = build(d);
	const before = sim.getMeleeAP(sim.targets[0]);
	const effect = new Effect({ effectType: EffectType.ApplyAura, auraType: AuraType.ModMeleeAttackPowerVersus, basePointsF: 36, miscValue: 2 });
	const spell = new Spell({ id: 1, schoolMask: 1, effects: [effect] });
	effect.applyEffectAura(sim.player, sim.aura_stats, spell, sim);
	assert.equal(sim.getMeleeAP(sim.targets[0]) - before, 36 * sim.final_stats.melee_ap_mod);
	effect.applyEffectAura(sim.player, sim.aura_stats, spell, sim, true);
	assert.equal(sim.getMeleeAP(sim.targets[0]), before);
});
test('disabled target slots leave no gaps in runtime indices', () => {
	const d = data({ targetenabled3: 'yes', targettype3: CreatureType.Dragonkin, targetenabled4: 'yes' });
	d.items = { mainhand: [equip(17705, 'mainhand')] };
	const sim = build(d);
	assert.deepEqual(sim.targets.map(t => t.index), [0, 1, 2]);
	assert.equal(sim.targets[1].type, CreatureType.Dragonkin);
	sim.run();
	assert.ok(sim.events.length > 0);
});
test('daggers use 1.7 normalized speed; other 1H and 2H are unchanged', () => {
	assert.equal(new Weapon({ subclassId: WeaponType.Dagger }, false, false, {}).normSpeed, 1.7);
	assert.equal(new Weapon({ subclassId: WeaponType.Sword1H }, false, false, {}).normSpeed, 2.4);
	assert.equal(new Weapon({ subclassId: WeaponType.Sword2H }, false, true, {}).normSpeed, 3.3);
});
test('fractional proc probability is retained, and zero is not replaced by fallback', () => {
	const spell = new Spell({ id: 1 });
	const w = new Weapon({ speed: 2.7, proc: { spell: 1, ppm: 1 } }, false, false, { 1: spell });
	assert.ok(Math.abs(w.procs[0].chance - 4.5) < 1e-10);
	const zero = new Weapon({ speed: 2.7, proc: { spell: 1, chance: 0 } }, false, false, { 1: spell });
	assert.equal(zero.procs[0].chance, 0);
});
test('gear comparison selects exact random suffix and does not combine 2H and offhand', () => {
	const d = data();
	const candidate = { id: 1, rand: 2, stats: { str: 10 }, speed: 2, subclassId: WeaponType.Sword1H };
	d.items = { mainhand: [{ ...candidate, rand: 1, stats: { str: 100 }, selected: true }, candidate, { ...candidate, id: 2 }], offhand: [equip(10750, 'offhand')], twohand: [{ id: 3, speed: 3, subclassId: WeaponType.Sword2H, stats: { str: 20 } }] };
	const p = new Player(d, 'mainhand', candidate);
	assert.equal(p.items.filter(i => i.id === 1).length, 1);
	assert.equal(p.items.find(i => i.id === 1).rand, 2);
	assert.equal(p.items.some(i => i.id === 2), false);
	const two = new Player(d, 'twohand', d.items.twohand[0]);
	assert.equal(two.mainhand.twohand, true);
	assert.equal(two.offhand, undefined);
	assert.equal(two.items.length, 1);
});
test('worker coordinator does not complete prematurely and allocates every iteration', () => {
	const prev = globalThis.Worker;
	class MockWorker { postMessage(message) { this.message = message; } }
	globalThis.Worker = MockWorker;
	try {
		const pool = new SimulationWorkers();
		let finishes = 0;
		const d = data({ simulations: 13 });
		pool.start(d, () => {}, () => finishes++);
		const active = pool.workers.filter(w => w.message);
		assert.equal(active.reduce((sum, w) => sum + w.message.data.iterations, 0), 13);
		const complete = w => w.onmessage({ data: { event: WorkerEvent.Finished, runId: w.message.runId } });
		complete(active[0]);
		assert.equal(finishes, 0);
		active.slice(1).forEach(complete);
		assert.equal(finishes, 1);
		pool.startVariants(d, [{}, { melee_ap: 20 }], () => {}, () => finishes++);
		assert.equal(pool.workers[1].message.data.custom.melee_ap, 20);
		complete(pool.workers[0]);
		assert.equal(finishes, 1);
		complete(pool.workers[1]);
		assert.equal(finishes, 2);
	} finally { globalThis.Worker = prev; }
});
