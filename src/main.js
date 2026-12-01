import { terrainAt } from "./terrain-types.js";
import { addCombatArt } from "./creatures/combat.js";
import { showPopulation } from "./population.js";
import { createInspector } from "./inspector.js";
import { createToolPicker } from "./tools.js";
import { addFlock } from "./creatures/sheep-sprite.js";
import { createTrees } from "./world/trees.js";
import { createCamp } from "./world/camp.js";
import { addCampArt, drawConstructionSite } from "./world/camp-art.js";
import { createSimulation } from "./simulation.js";
import kaplay from "kaplay";
import { addCameraControls } from "./camera.js";
import { TILE_SIZE } from "./terrain-layout.js";
import { addTerrain } from "./environment.js";
import { createDefaultMap } from "./world/default-map.js";

const k = kaplay({ global: false, background: [0, 0, 0] });
const clock = createSimulation();
const terrain = createDefaultMap();
const view = { grid: false, colorsOnly: false };
const paintTile = addTerrain(k, terrain, clock, view);
const trees = createTrees(k, terrain, clock);
let flock;
function animalAt(col, row) {
    if (!flock) return false;
    return flock.occupies(col, row);
}
const camp = createCamp(terrain, trees, animalAt);
const combatArt = addCombatArt(k, camp.combat);
const campSprites = addCampArt(k, camp, clock);
flock = addFlock(
    k,
    terrain,
    (col, row) => trees.hasTree(col, row) || camp.blocks(col, row) || camp.occupies(col, row),
    camp,
);

camp.prey = flock.creatures;
function updateWorld(dt) {
    flock.update(dt);
    camp.update(dt);
}
k.onUpdate(() => clock.advance(k.dt(), updateWorld));
const speeds = document.querySelectorAll("#speed-controls button");
for (const button of speeds) {
    button.onclick = () => {
        clock.speed = Number(button.dataset.speed);
        for (const choice of speeds) choice.setAttribute("aria-pressed", String(choice === button));
    };
}
k.onDraw(() => {
    if (view.colorsOnly) return;
    camp.forage.draw(k);
    // Draw lower feet last so nearby creatures appear in front.
    const sprites = [...combatArt.corpses(), ...flock.sprites(), ...campSprites()];
    sprites.sort((first, second) => first.y - second.y);
    trees.drawWithCreatures(sprites, ({ sprite, x, y, frame, flipX, scale = 1, offset = 0 }) => {
        k.drawSprite({ sprite, frame, flipX, scale, anchor: "bot", pos: k.vec2(x, y + offset) });
    });
    combatArt.drawFights();
    drawConstructionSite(k, camp.project);
});
const picker = createToolPicker();
const inspector = createInspector();
showPopulation(camp);

window.addEventListener("keydown", (event) => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === "1") view.grid = !view.grid;
    if (event.key === "2") {
        view.colorsOnly = !view.colorsOnly;
        inspector.hide();
    }
});

k.canvas.addEventListener("click", (event) => {
    if (k.loadProgress() < 1) return;
    const point = pointerInWorld(event);
    const col = Math.floor(point.x / TILE_SIZE);
    const row = Math.floor(point.y / TILE_SIZE);
    if (!view.colorsOnly) {
        const subject = camp.buildingAt(col, row) || creatureAt(point);
        if (subject) {
            inspector.show(subject, event.clientX, event.clientY);
            return;
        }
    }
    inspector.hide();
    if (!picker.state.tool) return;
    if (picker.state.tool === "animals") placeCreature(col, row);
    else paintGround(col, row);
});

// Convert the click to map coordinates after panning and zooming.
function pointerInWorld(event) {
    const bounds = k.canvas.getBoundingClientRect();
    const x = ((event.clientX - bounds.left) * k.width()) / bounds.width;
    const y = ((event.clientY - bounds.top) * k.height()) / bounds.height;
    return k.toWorld(k.vec2(x, y));
}

// Pick the frontmost creature when sprites overlap.
function creatureAt(point) {
    let creature = null;
    let front = -Infinity;
    const visibleCreatures = [
        ...camp.combat.bodies,
        ...flock.creatures,
        ...flock.wolves,
        ...camp.humans,
    ];
    for (const candidate of visibleCreatures) {
        const feet = candidate.position();
        if (
            Math.abs(point.x - feet.x) <= 10 &&
            point.y >= feet.y - 19 &&
            point.y <= feet.y + 3 &&
            feet.y >= front
        ) {
            creature = candidate;
            front = feet.y;
        }
    }
    return creature;
}

function placeCreature(col, row) {
    const human = import.meta.env.DEV && picker.state.animal === "human";
    if (human && camp.humans.length >= camp.capacity()) {
        picker.report("All tent beds are occupied.");
        return;
    }
    const placed = human ? camp.place(col, row) : flock.place(col, row);
    if (!placed) picker.report("Choose an empty land tile.");
    else if (human) picker.report("Human placed.");
    else picker.report("Sheep placed.");
}

function paintGround(col, row) {
    const { size, material } = picker.state;
    const radius = (size - 1) / 2;
    for (let r = row - radius; r <= row + radius; r++) {
        for (let c = col - radius; c <= col + radius; c++) {
            if (!terrainAt(terrain, c, r) || trees.hasTree(c, r) || camp.blocks(c, r)) continue;
            if (material === "water" && (flock.occupies(c, r) || camp.occupies(c, r))) continue;
            if (material !== "grass") camp.forage.remove(c, r);
            paintTile(c, r, material);
        }
    }
}

const worldWidth = terrain[0].length * TILE_SIZE;
const worldHeight = terrain.length * TILE_SIZE;
k.setCamPos((camp.center.col + 0.5) * TILE_SIZE, (camp.center.row + 0.5) * TILE_SIZE);
addCameraControls(k, worldWidth, worldHeight);

if (import.meta.env.DEV) {
    const position = k.vec2(12, 12);
    k.onDraw(() => {
        if (k.debug.inspect) return; // Inspect mode draws its own counter.
        k.drawText({
            text: `FPS ${k.debug.fps()}`,
            pos: position,
            size: 16,
            fixed: true,
        });
    });
}
