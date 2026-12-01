import { terrainAt } from "../terrain-types.js";
import { createCombat } from "../creatures/combat.js";
import { findClearing } from "./clearing.js";
export { addCampArt } from "./camp-art.js";
import { createHuman } from "../creatures/human.js";
import { addBuildings } from "./buildings.js";
import { createForage } from "./forage.js";

export function createCamp(terrain, trees, sheepAt) {
    const center = trees.clearing ?? findClearing(terrain);
    const tile = (x, y) => ({ col: center.col + x, row: center.row + y });
    const fire = { ...tile(0, 0), label: "Campfire", level: 1, w: 1, h: 1 };
    const storage = { ...tile(0, -5), label: "Camp supplies", level: 1, w: 1, h: 1 };
    const tents = [{ ...tile(-6, -2), label: "Tent", level: 1, w: 2, h: 2, beds: 4 }];
    const humans = [];
    const stock = {
        sticks: 0,
        berries: 0,
        herbs: 0,
        mushrooms: 0,
        stone: 0,
        flint: 0,
        pebbles: 0,
        meat: 0,
        wool: 0,
        meals: 0,
        rope: 0,
        logs: 0,
    };
    function occupies(col, row, except) {
        return (
            humans.some((h) => h !== except && h.occupies(col, row)) ||
            camp.combat.bodies.some((b) => b.state.col === col && b.state.row === row)
        );
    }
    function open(col, row, human) {
        const ground = terrainAt(terrain, col, row);
        return (
            ground &&
            ground !== "water" &&
            !trees.hasTree(col, row) &&
            !camp.blocks(col, row) &&
            !occupies(col, row, human) &&
            !sheepAt(col, row)
        );
    }
    const camp = {
        combat: createCombat(),
        terrain,
        center,
        fire,
        tents,
        trees,
        storage,
        stock,
        humans,
        occupies,
        open,
        level: 1,
    };
    addBuildings(camp);
    camp.forage = createForage(terrain, trees, camp);
    camp.prey = [];
    let nextHumanId = 0;
    function place(col, row, newborn = false) {
        const home = camp.availableHome();
        if (!home || !open(col, row)) return false;
        const h = createHuman(camp, col, row, nextHumanId++, newborn);
        h.home = home;
        h.onDeath = () => humans.splice(humans.indexOf(h), 1);
        humans.push(h);
        return true;
    }
    for (const [x, y] of [
        [-1, 0],
        [1, 0],
        [0, 1],
    ])
        place(center.col + x, center.row + y);
    let birthTimer = 30;
    let planTimer = 0;
    function tryBirth() {
        if (humans.length >= camp.capacity()) return;
        const healthy = humans.filter(
            (h) =>
                !h.state.fight && h.state.health >= 75 && h.state.maturity <= 0 && h.state.cooldown <= 0,
        );
        for (let i = 0; i < healthy.length; i++) {
            const a = healthy[i].state;
            for (const partner of healthy.slice(i + 1)) {
                const b = partner.state;
                if (Math.hypot(a.col - b.col, a.row - b.row) > 5) continue;
                for (const [dx, dy] of [
                    [0, 1],
                    [1, 0],
                    [0, -1],
                    [-1, 0],
                ]) {
                    if (!place(a.col + dx, a.row + dy, true)) continue;
                    a.cooldown = 30;
                    b.cooldown = 30;
                    birthTimer = 30;
                    return;
                }
            }
        }
    }
    function update(dt) {
        camp.combat.update(dt);
        camp.forage.update(dt);
        for (const human of humans) human.update(dt);
        birthTimer -= dt;
        planTimer -= dt;
        if (planTimer <= 0) {
            planTimer = 1;
            camp.nextProject();
            if (birthTimer <= 0) tryBirth();
        }
    }
    return Object.assign(camp, { place, update });
}
