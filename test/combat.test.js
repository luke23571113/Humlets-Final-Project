import test from "node:test";
import assert from "node:assert/strict";
import { createCombat, winChance } from "../src/creatures/combat.js";

function actor(species, strength) {
    return { species, state: { strength, col: 2, row: 3, next: { col: 3, row: 3 } }, onDeath() {} };
}

test("a timed fight produces a stationary carcass shared by scavengers and hunters", () => {
    const combat = createCombat(() => 0);
    const wolf = actor("Dire wolf", 3), sheep = actor("Sheep", 1);
    assert.ok(combat.start([wolf], sheep));
    assert.equal(combat.start([actor("Human", 4)], sheep), false);
    combat.update(2);
    assert.equal(combat.bodies.length, 0);
    assert.equal(wolf.state.fight, sheep.state.fight);
    combat.update(10);
    assert.equal(sheep.state.action, "Dead");
    assert.equal(sheep.state.next, null);
    const [body] = combat.bodies;
    const pos = body.position();
    combat.update(300);
    assert.deepEqual(body.position(), pos);
    body.owner = wolf;
    assert.deepEqual(combat.take(body,wolf), { meat: 6 });
    assert.deepEqual(body.items, { wool: 4 });
    const hunter = actor("Human", 4);
    body.owner = hunter;
    assert.deepEqual(combat.take(body,hunter), { wool: 4 });
    assert.equal(combat.bodies.length, 0);
    assert.deepEqual(combat.take(body,hunter), {});
});

test("evenly matched groups fight longer and a defeated human can die", () => {
    const combat = createCombat(() => 0.99);
    const hunter = actor("Human", 4);
    hunter.state.health = 12;
    combat.start([hunter],actor("Cow",4));
    const short = combat.fights[0].duration;
    combat.update(10);
    assert.equal(combat.bodies[0].species, "Human");
    combat.start([actor("Dire wolf",2),actor("Dire wolf",2)],actor("Cow",4));
    assert.ok(combat.fights[0].duration > short);
});

test("one-on-one odds and pack advantage", () => {
    const human = actor("Human",4), wolf = actor("Dire wolf",3);
    assert.equal(winChance([human],actor("Sheep",1)),0.9);
    assert.equal(winChance([wolf],actor("Sheep",1)),0.9);
    assert.equal(winChance([wolf],actor("Cow",4)),0.9);
    assert.equal(winChance([wolf],human),0.5);
    assert.equal(winChance([wolf,wolf,wolf],human),0.75);
});
