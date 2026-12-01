import { seededRandom } from "../world/random.js";
import { TILE_SIZE } from "../terrain-layout.js";

const drops = { Sheep: { meat: 6, wool: 4 }, Cow: { meat: 14 }, "Dire wolf": { meat: 4 }, Human: {} };
const species = Object.keys(drops);
// These are the odds for one healthy, unequipped hunter or wolf.
const matchups = {
    Human: { Sheep: 0.9, Cow: 0.5, "Dire wolf": 0.5 },
    "Dire wolf": { Sheep: 0.9, Cow: 0.9, Human: 0.5 },
};
const basePower = { Human: 4, "Dire wolf": 3, Sheep: 1, Cow: 4 };

export function winChance(attackers, target) {
    const kind = attackers[0].species;
    const odds = matchups[kind];
    let base = 0.5;
    if (odds && odds[target.species] != null) base = odds[target.species];
    let team = 0;
    for (const actor of attackers) team += strength(actor) / basePower[actor.species];
    const opponent = Math.max(0.05, strength(target) / basePower[target.species]);
    return (base * team) / (base * team + (1 - base) * opponent);
}

function strength(actor) {
    const state = actor.state;
    let power = 1;
    if (state.strength != null) power = state.strength;
    else if (state.difficulty != null) power = state.difficulty;
    let health = state.health;
    if (health == null) health = 100;
    let weapon = state.weapon;
    if (weapon == null) weapon = 0;
    return (power * health) / 100 + weapon;
}

export function createCombat(random = seededRandom(831)) {
    const fights = [];
    const bodies = [];

    // Remove the living actor and leave its resources on this tile.
    function kill(actor) {
        if (actor.removed) return;
        if (actor.interrupt) actor.interrupt();
        const s = actor.state;
        Object.assign(s, { action: "Dead", health: 0, next: null, progress: 0, fight: null });
        actor.removed = true;
        actor.onDeath();
        const kind = actor.species;
        const items = { ...drops[kind] };
        if (actor.dropCargo) Object.assign(items, actor.dropCargo());
        const body = {
            state: { col: s.col, row: s.row, action: "Dead" },
            species: kind,
            items,
            owner: null,
            fresh: 8,
            position: () => ({ x: (s.col + 0.5) * TILE_SIZE, y: (s.row + 1) * TILE_SIZE }),
            info() {
                const resources = [];
                for (const [item, count] of Object.entries(body.items)) {
                    resources.push(count + " " + item);
                }
                return {
                    title: s.name ?? kind,
                    rows: { State: "Dead", Resources: resources.join(", ") || "None" },
                };
            },
        };
        actor.body = body;
        bodies.push(body);
        return body;
    }
    function take(body, eater) {
        if (body.removed || body.fresh > 0 || body.owner !== eater) return {};
        let items = { ...body.items };
        if (eater.species === "Dire wolf") {
            if (!items.meat) return {};
            items = { meat: items.meat };
        }
        for (const key of Object.keys(items)) delete body.items[key];
        body.owner = null;
        if (!Object.keys(body.items).length) {
            body.removed = true;
            bodies.splice(bodies.indexOf(body), 1);
        }
        return items;
    }
    function start(team, target) {
        if (target.removed || target.state.fight) return false;
        const attackers = team.filter((a) => !a.removed && !a.state.fight && !(a.state.recovery > 0));
        if (!attackers.length) return false;
        let attack = 0;
        for (const actor of attackers) attack += strength(actor);
        const defense = Math.max(0.2, strength(target));
        // Evenly matched groups fight longer.
        const duration = 3 + (7 * Math.min(attack, defense)) / Math.max(attack, defense);
        const fight = {
            chance: winChance(attackers, target),
            attackers,
            target,
            attack,
            defense,
            duration,
            elapsed: 0,
        };
        for (const actor of [...attackers, target]) {
            if (actor.interrupt) actor.interrupt();
            Object.assign(actor.state, { fight, next: null, progress: 0 });
        }
        fights.push(fight);
        return true;
    }
    function update(dt) {
        for (const body of bodies) body.fresh = Math.max(0, body.fresh - dt);
        // Work backwards so finished fights can be removed safely.
        for (let i = fights.length - 1; i >= 0; i--) {
            const fight = fights[i];
            fight.elapsed += dt;
            if (fight.elapsed < fight.duration) continue;
            fights.splice(i, 1);
            for (const a of [...fight.attackers, fight.target]) a.state.fight = null;
            if (random() < fight.chance) {
                kill(fight.target);
            } else {
                const loser = fight.attackers[0];
                if (loser.state.health == null) loser.state.health = 100;
                loser.state.health -= 12 * fight.defense;
                loser.state.recovery = 10;
                if (
                    loser.state.health <= 0 ||
                    fight.target.species === "Human" ||
                    fight.target.species === "Dire wolf"
                )
                    kill(loser);
            }
        }
    }
    return { fights, bodies, start, update, take };
}

export function addCombatArt(k, combat) {
    k.loadSprite("carcasses", "./sprites/carcasses.png", { sliceX: 4 });
    function corpses() {
        return combat.bodies.map((b) => ({
            ...b.position(),
            sprite: "carcasses",
            frame: species.indexOf(b.species),
        }));
    }
    function drawFights() {
        const scale = Math.max(1, 0.8 / k.getCamScale().x);
        for (const fight of combat.fights) {
            const { x, y } = fight.target.position();
            const left = x - 10 * scale;
            const top = y - 20 - 5 * scale;
            k.drawRect({
                pos: k.vec2(left, top),
                width: 20 * scale,
                height: 4 * scale,
                color: k.rgb(69, 29, 25),
            });
            k.drawRect({
                pos: k.vec2(left + scale, top + scale),
                width: (18 * scale * fight.elapsed) / fight.duration,
                height: 2 * scale,
                color: k.rgb(224, 70, 61),
            });
        }
    }
    return { corpses, drawFights };
}
