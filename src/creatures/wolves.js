import { approach } from "../world/route.js";
import { faceTile, feetPosition, finishStep, occupiesTile } from "./movement.js";

const distance = (a, b) => Math.hypot(a.col - b.col, a.row - b.row);

export function createPack(home, starts, grazers, open, width, random, camp) {
    const wolves = [];
    let quarry;
    let fed = 8;
    let feeding = 0;
    let diner;
    let pursuit = 0;
    let waypoint = home;
    let reconsider = 0;
    let patrolTime = 0;

    function makeWolf(tile) {
        const state = {
            strength: 3,
            health: 100,
            recovery: 0,
            ...tile,
            facing: "left",
            next: null,
            progress: 0,
        };
        const wolf = {
            species: "Dire wolf",
            state,
            path: [],
            planIn: 0,
            occupies(col, row) {
                return occupiesTile(state, col, row);
            },
            position() {
                return feetPosition(state);
            },
            info() {
                let targetName = "Patrol grounds";
                if (quarry) targetName = quarry.species;
                let action = "Patrolling";
                if (quarry) action = "Hunting";
                if (feeding) action = "Feeding";
                if (state.fight) action = "Fighting";
                return {
                    title: "Dire wolf",
                    rows: {
                        State: action,
                        Target: targetName,
                        Pack: wolves.length,
                    },
                };
            },
        };
        return wolf;
    }
    for (const tile of starts) wolves.push(makeWolf(tile));

    // Keep the first target when two are equally near.
    function nearestTarget(leader, candidates, radius) {
        let closest;
        let bestDistance = Infinity;
        for (const animal of candidates) {
            const away = distance(leader, animal.state);
            if (away > radius || away >= bestDistance || distance(home, animal.state) > 50) continue;
            closest = animal;
            bestDistance = away;
        }
        return closest;
    }

    function update(dt) {
        if (!wolves.length) return;
        fed -= dt;
        patrolTime -= dt;
        reconsider -= dt;
        const lead = wolves[0].state;
        pursuit -= dt;
        if (
            quarry &&
            (pursuit <= 0 || quarry.removed || distance(home, quarry.state) > 52 || (diner && diner.removed))
        ) {
            if (diner && quarry.owner === diner) quarry.owner = null;
            quarry = null;
            diner = null;
            feeding = 0;
        }
        if (reconsider <= 0) {
            reconsider = 1;
            if (!quarry && fed <= 0 && !wolves.some((w) => w.state.fight)) {
                const carcasses = camp.combat.bodies.filter(
                    (body) => body.items.meat && body.fresh <= 0 && !body.owner,
                );
                quarry = nearestTarget(lead, carcasses, 36);
                if (quarry) {
                    diner = wolves[0];
                    quarry.owner = diner;
                } else {
                    quarry = nearestTarget(
                        lead,
                        grazers.filter((animal) => !animal.state.fight),
                        36,
                    );
                    if (!quarry) {
                        const travelers = camp.humans.filter(
                            (person) =>
                                !person.state.maturity &&
                                !person.state.fight &&
                                distance(camp.center, person.state) > 14,
                        );
                        quarry = nearestTarget(lead, travelers, 10);
                    }
                }
                if (quarry) pursuit = 40;
            }
            if (patrolTime <= 0 || distance(lead, waypoint) <= 3) {
                const col = home.col + Math.round(random() * 36 - 18);
                const row = home.row + Math.round(random() * 36 - 18);
                if (open(col, row)) waypoint = { col, row };
                patrolTime = 10;
            }
        }
        movePack(lead, dt);
        if (quarry) meetTarget(dt);
    }

    function movePack(lead, dt) {
        for (const [i, wolf] of wolves.entries()) {
            const state = wolf.state;
            if (state.fight) continue;
            state.recovery -= dt;
            wolf.planIn -= dt;
            if (state.next) {
                state.progress = Math.min(1, state.progress + dt * (quarry ? 3.2 : 2));
                if (state.progress >= 1) finishStep(state);
                continue;
            }
            let target = lead;
            let reach = 3;
            if (quarry || i === 0) {
                target = quarry ? quarry.state : waypoint;
                reach = 1.5;
            }
            if (distance(state, target) <= reach) {
                wolf.path = [];
                continue;
            }
            if (wolf.planIn <= 0) {
                const canEnter = (col, row) => open(col, row, wolf);
                const path = approach(state, target, canEnter, width, reach);
                wolf.path = path || [];
                wolf.planIn = 1 + i * 0.12;
            }
            const next = wolf.path.shift();
            if (!next || !open(next.col, next.row, wolf)) continue;
            state.facing = faceTile(state, next);
            state.next = next;
        }
    }

    function meetTarget(dt) {
        const nearby = wolves.filter(
            (w) => !w.state.fight && w.state.recovery <= 0 && distance(w.state, quarry.state) <= 1.5,
        );
        if (diner) {
            if (!nearby.length) return;
            feeding += dt;
            if (feeding < 4) return;
            const meal = camp.combat.take(quarry, diner);
            if (meal.meat) fed = 35;
            feeding = 0;
            quarry = null;
            diner = null;
        } else if (nearby.length >= 1 && camp.combat.start(nearby, quarry)) {
            quarry = null;
        }
    }
    return { wolves, update };
}
