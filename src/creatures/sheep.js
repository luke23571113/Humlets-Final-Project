import { feetPosition, finishStep, occupiesTile } from "./movement.js";
import { TERRAIN_TYPES, terrainAt } from "../terrain-types.js";
import { seededRandom } from "../world/random.js";

const directions = [
    { dx: 0, dy: 1, facing: "down" },
    { dx: -1, dy: 0, facing: "left" },
    { dx: 0, dy: -1, facing: "up" },
    { dx: 1, dy: 0, facing: "right" },
];

export function createSheep(
    terrain,
    isBlocked,
    spawn,
    seed = 492,
    species = "Sheep",
    threatAt = () => null,
) {
    const random = seededRandom(seed);
    const groundAt = (col, row) => terrainAt(terrain, col, row);
    const canGraze = (col, row) => groundAt(col, row) === "grass";
    function openSteps(col, row) {
        const steps = [];
        for (const direction of directions) {
            const nextCol = col + direction.dx;
            const nextRow = row + direction.dy;
            const ground = TERRAIN_TYPES[groundAt(nextCol, nextRow)];
            if (ground && ground.walkSpeedPercent > 0 && !isBlocked(nextCol, nextRow)) {
                steps.push({ col: nextCol, row: nextRow, facing: direction.facing });
            }
        }
        return steps;
    }

    // Start on the nearest open grass to the center of the camera.
    if (!spawn) {
        let bestDistance = Infinity;
        for (let row = 0; row < terrain.length; row++) {
            for (let col = 0; col < terrain[row].length; col++) {
                const distance =
                    Math.abs(col - terrain[row].length / 2) + Math.abs(row - terrain.length / 2);
                if (distance < bestDistance && canGraze(col, row) && !isBlocked(col, row)) {
                    bestDistance = distance;
                    spawn = { col, row };
                }
            }
        }
    }
    if (!spawn) throw new Error("The sheep needs an open grass tile to spawn.");

    const state = {
        ...spawn,
        goal: "explore",
        action: "idle",
        facing: "down",
        hunger: 62,
        energy: 74,
        elapsed: 0,
        duration: 1,
        next: null,
        progress: 0,
    };

    function start(goal, action, duration) {
        Object.assign(state, { goal, action, duration, elapsed: 0 });
    }

    // Search nearby walkable tiles in rings and remember the first step to each.
    function stepToGrass(steps) {
        const seen = new Set([state.row * terrain[0].length + state.col]);
        const queue = steps.map((first) => ({ tile: first, first, distance: 1 }));
        for (let i = 0; i < queue.length; i++) {
            const { tile, first, distance } = queue[i];
            const key = tile.row * terrain[0].length + tile.col;
            if (seen.has(key)) continue;
            seen.add(key);
            if (canGraze(tile.col, tile.row)) return first;
            if (distance < 8) {
                for (const next of openSteps(tile.col, tile.row)) {
                    queue.push({ tile: next, first, distance: distance + 1 });
                }
            }
        }
        return null;
    }

    function decide() {
        const threat = threatAt(state.col, state.row);
        if (threat) {
            const distance = (t) => Math.hypot(t.col - threat.col, t.row - threat.row);
            const escapeSteps = openSteps(state.col, state.row);
            let next;
            for (const step of escapeSteps) {
                if (!next || distance(step) > distance(next)) next = step;
            }
            if (next && distance(next) > distance(state)) {
                state.next = next;
                state.facing = next.facing;
                state.progress = 0;
                return start("escape", "walk", 0);
            }
        }
        if (state.energy < 22) return start("recover", "sleep", 9);
        const hungry = state.hunger >= 60 || (state.goal === "eat" && state.hunger > 22);
        if (hungry && canGraze(state.col, state.row)) return start("eat", "graze", 3);
        if (!hungry && random() < 0.22) {
            return start("explore", state.energy < 60 ? "rest" : "idle", 1 + random() * 2);
        }
        const steps = openSteps(state.col, state.row);
        let goal = "explore";
        if (hungry) goal = "eat";
        if (steps.length === 0) return start(goal, "idle", 1);
        const forward = steps.find((step) => step.facing === state.facing);
        if (forward && random() < 0.5) {
            state.next = forward;
        } else {
            const index = Math.floor(random() * steps.length);
            state.next = steps[index];
        }
        if (hungry) {
            const grassStep = stepToGrass(steps);
            if (grassStep) state.next = grassStep;
        }
        state.facing = state.next.facing;
        state.progress = 0;
        start(goal, "walk", 0);
    }

    function update(dt) {
        if (state.fight || state.action === "Dead") return;
        const action = state.action;
        const eating = action === "graze" && canGraze(state.col, state.row);
        state.hunger = Math.max(0, Math.min(100, state.hunger + dt * (eating ? -9 : 1.6)));
        let recovery = -1.1;
        if (action === "sleep") recovery = 6;
        if (action === "rest") recovery = 1.2;
        state.energy = Math.max(0, Math.min(100, state.energy + dt * recovery));
        state.elapsed += dt;
        if (action === "walk") {
            const { col, row } = state.next;
            const ground = TERRAIN_TYPES[groundAt(col, row)];
            if (!ground || !ground.walkSpeedPercent || isBlocked(col, row)) {
                state.next = null;
                state.progress = 0;
            } else {
                let pace = 1.5;
                if (state.goal === "escape") pace = 2.4;
                state.progress += (dt * pace * ground.walkSpeedPercent) / 100;
                if (state.progress < 1) return;
                finishStep(state);
            }
        } else if (
            state.elapsed < state.duration &&
            (action !== "graze" || eating) &&
            !threatAt(state.col, state.row)
        ) {
            return;
        }
        decide();
    }

    function occupies(col, row) {
        return occupiesTile(state, col, row);
    }

    function position() {
        return feetPosition(state);
    }

    function info() {
        return {
            title: species,
            rows: {
                State: state.fight ? "Fighting" : state.action,
                Goal: state.goal,
                Hunger: Math.round(state.hunger) + " / 100",
                Energy: Math.round(state.energy) + " / 100",
            },
        };
    }
    return {
        species,
        state,
        update,
        occupies,
        position,
        info,
        interrupt: () => start("escape", "idle", 0.2),
    };
}
