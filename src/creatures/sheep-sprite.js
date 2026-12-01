import { terrainAt } from "../terrain-types.js";
import { seededRandom } from "../world/random.js";
import { createPack } from "./wolves.js";
import { createSheep } from "./sheep.js";

const actions = ["idle", "walk", "graze", "rest", "sleep"];
const views = ["down", "left", "up"];
const frameSeconds = { idle: 0.3, walk: 0.1, graze: 0.3, rest: 0.6, sleep: 0.6 };

export function addFlock(k, terrain, blockedByWorld, camp) {
    const { center } = camp;
    const flock = [];
    const packs = [];
    const wolves = [];
    const random = seededRandom(722);
    let seed = 492;
    function occupies(col, row, except) {
        return (
            wolves.some((w) => w !== except && w.occupies(col, row)) ||
            flock.some((sheep) => sheep !== except && sheep.occupies(col, row))
        );
    }
    function nearbyWolf(col, row) {
        for (const wolf of wolves) {
            const distance = Math.abs(wolf.state.col - col) + Math.abs(wolf.state.row - row);
            if (distance <= 4) return wolf.state;
        }
    }

    function spawn(tile, species) {
        let sheep;
        const blocked = (col, row) => blockedByWorld(col, row) || occupies(col, row, sheep);
        sheep = createSheep(terrain, blocked, tile, seed++, species, nearbyWolf);
        sheep.state.difficulty = species === "Cow" ? 4 : 1;
        sheep.onDeath = () => flock.splice(flock.indexOf(sheep), 1);
        flock.push(sheep);
    }
    function place(col, row, species = "Sheep") {
        const ground = terrainAt(terrain, col, row);
        if (!ground || ground === "water" || blockedByWorld(col, row) || occupies(col, row))
            return false;
        spawn({ col, row }, species);
        return true;
    }
    function open(c, r, except) {
        return (
            terrainAt(terrain, c, r) &&
            terrain[r][c] !== "water" &&
            !blockedByWorld(c, r) &&
            !occupies(c, r, except)
        );
    }
    function seedGroup(dx, dy, count, species) {
        let placed = 0;
        for (let i = 0; i < 150 && placed < count; i++) {
            const col = center.col + dx + Math.floor(random() * 11) - 5;
            const row = center.row + dy + Math.floor(random() * 11) - 5;
            if (terrainAt(terrain, col, row) === "grass" && place(col, row, species)) placed++;
        }
    }
    for (const [x, y] of [
        [-8, 4],
        [9, 5],
        [15, -7],
        [-4, -11],
    ])
        seedGroup(x, y, 7, "Sheep");
    seedGroup(12, 9, 5, "Cow");
    for (const [dx, dy] of [
        [19, -10],
        [22, 13],
    ]) {
        const starts = [];
        for (let i = 0; i < 80 && starts.length < 3; i++) {
            const col = center.col + dx + Math.floor(random() * 5) - 2;
            const row = center.row + dy + Math.floor(random() * 5) - 2;
            if (open(col, row) && !starts.some((t) => t.col === col && t.row === row))
                starts.push({ col, row });
        }
        if (starts.length < 2) continue;
        const pack = createPack(starts[0], starts, flock, open, terrain[0].length, random, camp);
        packs.push(pack);
        wolves.push(...pack.wolves);
        for (const wolf of pack.wolves) {
            wolf.onDeath = () => {
                pack.wolves.splice(pack.wolves.indexOf(wolf), 1);
                wolves.splice(wolves.indexOf(wolf), 1);
            };
        }
    }
    k.loadSprite("cow", "./sprites/cow.png", { sliceX: 3 });
    k.loadSprite("dire-wolf", "./sprites/dire-wolf.png", { sliceX: 3 });
    let arrival = 18;
    k.loadSprite("sheep", "./sprites/sheep.png", { sliceX: 4, sliceY: 15 });
    function update(dt) {
        for (const sheep of flock) sheep.update(dt);
        for (const pack of packs) pack.update(dt);
        arrival -= dt;
        if (arrival > 0) return;
        arrival = 18;
        // Replenish the herd in the nearby meadow.
        if (flock.length < 33) {
            const cows = flock.filter((animal) => animal.species === "Cow");
            const species = cows.length < 5 ? "Cow" : "Sheep";
            for (let i = 0; i < 16; i++) {
                const angle = random() * Math.PI * 2;
                const col = center.col + Math.round(12 * Math.cos(angle));
                const row = center.row + Math.round(12 * Math.sin(angle));
                if (terrainAt(terrain, col, row) === "grass" && place(col, row, species)) break;
            }
        }
    }

    function sprites() {
        const result = [];
        for (const wolf of wolves) result.push(directional(wolf, "dire-wolf"));
        for (const animal of flock) {
            if (animal.species === "Cow") {
                result.push(directional(animal, "cow"));
                continue;
            }
            const { action, facing, elapsed } = animal.state;
            const row = actions.indexOf(action) * 3 + viewIndex(facing);
            const pose = Math.floor(elapsed / frameSeconds[action]) % 4;
            result.push({
                ...animal.position(),
                sprite: "sheep",
                frame: row * 4 + pose,
                flipX: facing === "right",
                offset: 3,
            });
        }
        return result;
    }

    // The right-facing view uses the left-facing art flipped horizontally.
    function viewIndex(facing) {
        if (facing === "right") return views.indexOf("left");
        return views.indexOf(facing);
    }

    function directional(animal, sprite) {
        const s = animal.state;
        const flipX = s.facing === "right";
        return {
            ...animal.position(),
            sprite,
            frame: viewIndex(s.facing),
            flipX,
            offset: s.next ? -Math.round(Math.sin(Math.PI * s.progress)) : 0,
        };
    }
    return { place, occupies, update, sprites, creatures: flock, wolves };
}
