import test from "node:test";
import assert from "node:assert/strict";
import { createDefaultMap } from "../src/world/default-map.js";
import { createTrees } from "../src/world/trees.js";
import { createCamp } from "../src/world/camp.js";
import { addFlock } from "../src/creatures/sheep-sprite.js";

test("the starter colony feeds itself and expands beyond two tents", () => {
    const k = { loadSprite() {}, loadSpriteAtlas() {}, vec2: (x,y) => ({x,y}) };
    const terrain = createDefaultMap();
    const trees = createTrees(k, terrain);
    let flock;
    function animalAt(col, row) {
        if (!flock) return false;
        return flock.occupies(col, row);
    }
    const camp = createCamp(terrain, trees, animalAt);
    flock = addFlock(k, terrain, (c,r) => trees.hasTree(c,r) || camp.blocks(c,r) || camp.occupies(c,r), camp);
    camp.prey = flock.creatures;
    assert.equal(flock.creatures.filter(a => a.species === "Sheep").length, 28);
    assert.equal(flock.creatures.filter(a => a.species === "Cow").length, 5);
    assert.equal(flock.wolves.length, 6);
    let meals = 0, rope = 0, births = 0;
    for (let i = 0; i < 14000 && camp.storage.level < 2; i++) {
        flock.update(0.1);
        const count = camp.humans.length;
        camp.update(0.1);
        if (camp.humans.length > count) {
            assert.ok(i >= (births + 1) * 300 - 1);
            births++;
        }
        assert.ok(camp.humans.length <= camp.capacity());
        meals = Math.max(meals, camp.stock.meals);
        rope = Math.max(rope, camp.stock.rope);
    }
    assert.equal(camp.level, 2);
    assert.equal(camp.storage.level, 2);
    assert.deepEqual([camp.storage.w, camp.storage.h], [3, 3]);
    for (const house of camp.tents.filter(t => t.level === 2)) assert.deepEqual([house.w, house.h], [3, 3]);
    const buildings = [camp.fire, camp.storage, ...camp.tents];
    for (const [index, a] of buildings.entries()) {
        for (const b of buildings.slice(index + 1)) {
            const horizontal = Math.max(a.col - b.col - b.w, b.col - a.col - a.w);
            const vertical = Math.max(a.row - b.row - b.h, b.row - a.row - a.h);
            assert.ok(Math.max(horizontal, vertical) >= 2);
        }
    }
    assert.ok(camp.tents.some(t => t.level === 2));
    assert.ok(meals > 0 && rope > 0);
    assert.ok(camp.tents.length >= 3 && births >= 5);
    assert.ok(Object.values(camp.stock).every(n => n >= 0));
});

test("birth needs two healthy adults, a cooldown and a free bed", () => {
    const map = Array.from({ length: 25 }, () => Array(25).fill("grass"));
    const camp = createCamp(map, { hasTree: () => false }, () => false);
    for (const h of camp.humans) {
        h.update = () => {};
        h.state.health = 50;
    }
    camp.update(30);
    assert.equal(camp.humans.length, 3);
    camp.humans[0].state.health = camp.humans[1].state.health = 75;
    camp.update(1);
    assert.equal(camp.humans.length, 4);
    assert.equal(camp.humans[3].state.maturity, 60);
    assert.equal(camp.humans[0].state.cooldown, 30);
    for (const h of camp.humans) h.state.cooldown = 0;
    camp.update(31);
    assert.equal(camp.humans.length, 4);
});
