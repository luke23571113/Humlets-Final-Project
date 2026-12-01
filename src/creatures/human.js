import { tryWorkerJob } from "./worker.js";
import { distanceTo } from "../world/buildings.js";
import { approach, route } from "../world/route.js";
import { faceTile, feetPosition, finishStep, occupiesTile } from "./movement.js";
import { seededRandom } from "../world/random.js";

const roles = [
    { name: "Forager", speed: 2.7, hungerRate: 0.48 },
    { name: "Hunter", speed: 3.3, hungerRate: 0.67 },
    { name: "Worker", speed: 2.5, hungerRate: 0.55 },
];
const names = ["Reed", "Flint", "Ochre", "Willow", "Rush", "Fern", "Ash", "Briar"];
const near = (col, row, tile) => Math.max(Math.abs(col - tile.col), Math.abs(row - tile.row)) <= 1;

export function createHuman(camp, col, row, index, newborn) {
    const role = roles[index % roles.length];
    const random = seededRandom(192 + index * 711);
    let name = names[index % names.length];
    if (index >= names.length) name += " " + (1 + Math.floor(index / names.length));
    const state = {
        col,
        row,
        name,
        role: role.name,
        health: 100,
        hunger: 15,
        cooldown: 0,
        maturity: newborn ? 60 : 0,
        variant: index % 5,
        goal: "Help the camp",
        action: "Looking for work",
        cargo: {},
        facing: "down",
        next: null,
        progress: 0,
    };
    const human = {
        species: "Human",
        interrupt: finish,
        state,
        update,
        occupies,
        position,
        info,
        dropCargo() {
            const items = { ...state.cargo };
            const shipment = state.shipment;
            if (shipment) {
                const item = shipment.project.item;
                if (items[item] == null) items[item] = 0;
                items[item] += shipment.amount;
            }
            return items;
        },
    };
    const open = (c, r) => camp.open(c, r, human);
    const { stock } = camp;
    state.strength = role.name === "Hunter" ? 4 : 2;
    state.weapon = 0;
    state.recovery = 0;
    state.shipment = null;
    let job;
    let delay = 0.3 + random();

    function finish() {
        if (job && job.target.owner === human) job.target.owner = null;
        state.patrolTarget = null;
        state.quarry = null;
        job = null;
        delay = 0.35 + random() * 0.65;
    }
    function start(goal, action, match, arrive, claim = false) {
        const found = route(state, match, open, camp.terrain[0].length);
        if (!found) return false;
        job = { ...found, arrive };
        if (claim) job.target.owner = human;
        state.goal = goal;
        state.action = action;
        return true;
    }
    function at(tile) {
        // Routes end beside a building or within one tile of a creature.
        return function matches(col, row) {
            if (tile.w) {
                if (distanceTo(tile, col, row) === 1) return tile;
            } else if (near(col, row, tile)) {
                return tile;
            }
        };
    }
    function gather(items, wide = false) {
        return start(
            "Stock the supply pile",
            "Gather " + items.join(" or "),
            (c, r) => {
                if (wide && Math.hypot(c - camp.center.col, r - camp.center.row) < 9) return false;
                const patch = camp.forage.at(c, r);
                if (patch && patch.amount > 0 && !patch.owner && items.includes(patch.item))
                    return patch;
            },
            (patch) => {
                if (camp.forage.at(patch.col, patch.row) === patch)
                    state.cargo[patch.item] = camp.forage.harvest(patch);
            },
            true,
        );
    }
    function hunt() {
        const distance = (a) => Math.hypot(a.state.col - state.col, a.state.row - state.row);
        const bodies = camp.combat.bodies.filter(
            (b) => !b.owner && b.fresh <= 0 && Object.keys(b.items).length && distance(b) <= 56,
        );
        const prey = camp.prey.filter((a) => !a.owner && !a.state.fight && distance(a) <= 56);
        // Try nearby carcasses first, then living prey.
        const nearestFirst = (a, b) => distance(a) - distance(b);
        bodies.sort(nearestFirst);
        prey.sort(nearestFirst);
        const candidates = bodies.concat(prey).slice(0, 6);
        for (const target of candidates) {
            const path = approach(state, target.state, open, camp.terrain[0].length);
            if (!path) continue;
            const dead = target.state.action === "Dead";
            job = {
                path: path.slice(0, 8),
                target,
                arrive() {
                    if (target.removed || !near(state.col, state.row, target.state)) return;
                    if (dead) {
                        state.cargo = camp.combat.take(target, human);
                        return;
                    }
                    const team = camp.humans.filter(
                        (h) =>
                            h.state.role === "Hunter" &&
                            !h.state.maturity &&
                            Math.hypot(h.state.col - target.state.col, h.state.row - target.state.row) <=
                                4,
                    );
                    camp.combat.start(team, target);
                },
            };
            target.owner = human;
            state.quarry = dead ? null : target;
            state.goal = "Bring supplies to camp";
            state.action = dead ? "Approaching carcass" : "Tracking game";
            return true;
        }
        return false;
    }
    function patrol() {
        const leader = camp.humans.find((h) => h.state.role === "Hunter" && !h.state.maturity);
        if (leader && leader !== human) {
            const dest = leader.state.patrolTarget ?? leader.state;
            return start("Patrol with hunters", "Joining hunting party", at(dest));
        }
        return explore(32, "Patrol hunting grounds");
    }
    function explore(radius, goal) {
        const angle = random() * Math.PI * 2;
        const range = Math.round(radius * (0.4 + random() * 0.6));
        const dest = {
            col: camp.center.col + Math.round(range * Math.cos(angle)),
            row: camp.center.row + Math.round(range * Math.sin(angle)),
        };
        if (!open(dest.col, dest.row) || !start(goal, goal, at(dest))) return false;
        state.patrolTarget = dest;
        return true;
    }
    function depositCargo() {
        for (const [item, amount] of Object.entries(state.cargo)) stock[item] += amount;
        state.cargo = {};
    }

    function tryEating() {
        if (state.hunger <= 45) return false;
        const food = ["meals", "berries", "mushrooms"].find((item) => stock[item] > 0);
        if (!food) return false;
        function eat() {
            if (!stock[food]) return;
            stock[food]--;
            state.hunger = Math.max(0, state.hunger - 45);
        }
        return start("Eat", "Going for food", at(camp.storage), eat);
    }

    function tryHunting() {
        function canMakeSpear() {
            return stock.flint > 1 && stock.sticks > 1;
        }
        function makeSpear() {
            if (!canMakeSpear()) return;
            stock.flint--;
            stock.sticks--;
            state.weapon = 2;
        }
        if (!state.weapon && canMakeSpear()) {
            if (start("Equip for hunting", "Fitting flint spear", at(camp.storage), makeSpear))
                return true;
        }
        if (state.recovery > 0 || (stock.meat >= 12 && stock.wool + stock.rope >= 2)) return false;
        const scout = camp.humans.find((person) => person !== human && person.state.quarry);
        if (scout && start("Help the hunt", "Joining hunting party", at(scout.state.quarry.state)))
            return true;
        return hunt();
    }

    function tryAdultWork() {
        if (state.role === "Worker" && tryWorkerJob(camp, state, start, at)) return true;
        if (state.role === "Hunter" && tryHunting()) return true;

        // Any adult can bring home supplies the camp is short of.
        const project = camp.project;
        const needsSticks =
            !project.complete &&
            project.item === "sticks" &&
            stock.sticks + project.delivered < project.cost;
        if (needsSticks && gather(["sticks"])) return true;
        const needsFood = stock.berries + stock.mushrooms < camp.humans.length * 3;
        if (needsFood && gather(["berries", "mushrooms"])) return true;
        const supplies = ["sticks", "herbs", "flint", "pebbles", "stone"].filter(
            (item) => stock[item] < 12,
        );
        if (supplies.length > 0) {
            if (state.role === "Forager" && random() < 0.5 && gather(supplies, true)) return true;
            if (gather(supplies)) return true;
        }
        if (state.role === "Hunter" && state.recovery <= 0) return patrol();
        if (state.role === "Forager") return explore(16, "Scout for forage");
        return false;
    }

    // Deliver carried items, eat, then look for work.
    function choose() {
        if (Object.keys(state.cargo).length > 0) {
            if (start("Replenish stores", "Carrying supplies home", at(camp.storage), depositCargo))
                return;
        } else {
            if (tryEating()) return;
            if (state.maturity === 0 && tryAdultWork()) return;
        }
        // Take a short walk around the fire when the stores are full.
        const dest = {
            col: camp.center.col + Math.floor(random() * 11) - 5,
            row: camp.center.row + Math.floor(random() * 9) - 4,
        };
        state.goal = state.maturity ? "Grow up at camp" : "Stay near camp";
        state.action = "Resting";
        if (open(dest.col, dest.row)) start(state.goal, "Walking around camp", at(dest));
        if (!job) delay = 1 + random();
    }
    function resumeDelivery() {
        const { project, amount } = state.shipment;
        if (project.complete) {
            state.cargo[project.item] = amount;
            state.shipment = null;
            return true;
        }
        function unload() {
            const delivered = Math.min(amount, project.cost - project.delivered);
            project.delivered += delivered;
            if (amount > delivered) state.cargo[project.item] = amount - delivered;
            state.shipment = null;
        }
        if (start(project.label, "Delivering " + project.item, camp.besideSite, unload)) return true;
        delay = 1;
        return false;
    }

    function update(dt) {
        if (state.fight || human.removed) return;
        state.recovery -= dt;
        state.cooldown = Math.max(0, state.cooldown - dt);
        state.maturity = Math.max(0, state.maturity - dt);
        state.hunger = Math.min(100, state.hunger + role.hungerRate * dt);
        let healthChange = 0;
        if (state.hunger >= 85) healthChange = -dt;
        if (state.hunger < 50) healthChange = dt;
        state.health = Math.max(1, Math.min(100, state.health + healthChange));
        if (state.next) {
            state.progress = Math.min(1, state.progress + dt * role.speed);
            if (state.progress === 1) finishStep(state);
            return;
        }
        delay -= dt;
        if (delay > 0) return;
        if (!job && state.shipment && !resumeDelivery()) return;
        if (!job) choose();
        if (!job) return;
        const next = job.path.shift();
        if (!next) {
            if (
                state.action === "Approaching carcass" &&
                !job.target.removed &&
                near(state.col, state.row, job.target.state)
            ) {
                state.action = "Harvesting carcass";
                delay = 2;
                return;
            }
            if (state.action === "Chop tree") {
                state.action = "Chopping";
                delay = 2;
                return;
            }
            if (job.arrive) job.arrive(job.target);
            finish();
        } else if (!open(next.col, next.row)) {
            finish();
        } else {
            state.facing = faceTile(state, next);
            state.next = next;
        }
    }
    function occupies(col, row) {
        return occupiesTile(state, col, row);
    }

    function position() {
        return feetPosition(state);
    }

    function info() {
        let equipment = "None";
        if (state.weapon) equipment = "Flint spear";
        if (state.axe) equipment = "Flint axe";
        const carrying = [];
        if (state.shipment) {
            carrying.push(state.shipment.amount + " " + state.shipment.project.item);
        } else {
            for (const [item, count] of Object.entries(state.cargo)) carrying.push(count + " " + item);
        }
        return {
            title: state.name,
            rows: {
                Role: state.maturity ? "Young villager" : state.role,
                State: state.fight ? "Fighting" : state.action,
                Goal: state.goal,
                Health: Math.round(state.health),
                Hunger: Math.round(state.hunger),
                Carrying: carrying.join(", ") || "Empty",
                Equipment: equipment,
                Construction: camp.project.complete ? "Complete" : camp.project.label,
                Housing: camp.humans.length + " / " + camp.capacity() + " beds",
            },
        };
    }
    return human;
}
