import test from "node:test";
import assert from "node:assert/strict";
import { addCampArt, createCamp } from "../src/world/camp.js";

test("the delivered stick pile renders where the second tent will stand", () => {
    const terrain = Array.from({ length: 15 }, () => Array(15).fill("grass"));
    const camp = createCamp(terrain, { hasTree: () => false }, () => false);
    const sprites = addCampArt({ loadSprite() {} }, camp, { time: 0 });

    assert.equal(camp.project.progress(), 0);
    camp.project.delivered = 2;
    assert.equal(camp.project.info().rows.Construction, "12%");
    const stickPiles = sprites().filter(sprite => sprite.sprite === "sticks");
    const pile = stickPiles[stickPiles.length - 1];
    camp.project.delivered = camp.project.cost;
    camp.build(5);
    assert.equal(camp.project.progress(), 1);
    const tent = sprites().find(sprite => sprite.sprite === "second-tent");
    assert.equal(tent.x, pile.x + 8);
    assert.equal(tent.y, pile.y + 16);
});

test("three occupied homes unlock a ten-stick hearth", () => {
    const terrain = Array.from({ length: 25 }, () => Array(25).fill("grass"));
    const camp = createCamp(terrain, { hasTree: () => false }, () => false);
    function finishTent() {
        camp.project.delivered = camp.project.cost;
        camp.build(5);
    }
    function addResidents(count) {
        for (let r = 2; r < 9 && count; r++) {
            for (let c = 2; c < 9 && count; c++) {
                if (camp.place(c,r)) count--;
            }
        }
        assert.equal(count, 0);
    }
    finishTent();
    addResidents(4);
    camp.nextProject();
    finishTent();
    camp.nextProject();
    assert.equal(camp.level, 1);
    assert.ok(camp.project.complete);
    addResidents(2);
    // Move the three starters out of the future hearth footprint.
    for (let i = 0; i < 3; i++) {
        const starter = camp.humans[i];
        starter.state.col = 20;
        starter.state.row = 15 + i;
    }
    camp.nextProject();
    assert.equal(camp.project.kind, "hearth");
    assert.equal(camp.buildingAt(camp.center.col + 1, camp.center.row + 1), camp.project);
    camp.project.delivered = 9;
    camp.build(5);
    assert.equal(camp.level, 1);
    camp.project.delivered = 10;
    camp.build(5);
    assert.equal(camp.level, 2);
    assert.equal(camp.buildingAt(camp.center.col + 1, camp.center.row + 1), camp.fire);
});
