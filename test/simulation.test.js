import test from "node:test";
import assert from "node:assert/strict";
import { createSimulation } from "../src/simulation.js";

test("pause freezes the world and speed changes preserve small update steps", () => {
    const clock = createSimulation();
    clock.advance(1, () => assert.fail("The simulation advanced before a speed was selected"));
    assert.equal(clock.time, 0);
    let ticks = 0;
    for (const speed of [1, 0, 4, 2, 0, 1]) {
        const before = ticks;
        clock.speed = speed;
        for (let i = 0; i < 60; i++) clock.advance(1 / 60, dt => {
            assert.equal(dt, 1 / 30);
            ticks++;
        });
        assert.equal(ticks - before, speed * 30);
    }
    assert.ok(Math.abs(clock.time - 8) < 0.00001);
});
