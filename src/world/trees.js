import { findClearing } from "./clearing.js";
import { TILE_SIZE } from "../terrain-layout.js";
import { seededRandom } from "./random.js";

const biomes = {
    ridge: { density: 0.92, species: ["spruce", "spruce", "spruce", "birch"] },
    woodland: { density: 0.82, species: ["oak", "oak", "birch", "rowan"] },
    riverbank: { density: 0.62, species: ["birch", "birch", "oak", "rowan"] },
    meadow: { density: 0.23, species: ["rowan", "rowan", "birch", "oak"] },
};

const treeForms = ["", "-young", "-mature"];
// Each species lists its log yield in the same order as treeForms.
const logYields = { oak: [24, 14, 34], spruce: [22, 12, 30], birch: [18, 10, 26], rowan: [16, 8, 22] };
const SHORE_CLEARANCE = 6;

function waterWithin(terrain, x, y, radius) {
    const left = Math.max(0, x - radius);
    const right = Math.min(terrain[0].length - 1, x + radius);
    for (let row = Math.max(0, y - radius); row <= Math.min(terrain.length - 1, y + radius); row++) {
        for (let col = left; col <= right; col++) {
            if (terrain[row][col] === "water") return true;
        }
    }
    return false;
}

function biomeAt(terrain, x, y) {
    if (waterWithin(terrain, x, y, 12)) return biomes.riverbank;

    // Curved woodland boundaries leave broad clearings between forests.
    if (y < terrain.length * 0.34 + 17 * Math.sin(x / 29)) return biomes.ridge;
    const cover = Math.sin(x / 27) + Math.cos(y / 23);
    return cover > -0.25 ? biomes.woodland : biomes.meadow;
}

export function createTrees(k, terrain, clock) {
    k.loadSpriteAtlas("./sprites/trees.png", "./sprites/trees.json");

    const random = seededRandom(314);
    const clearing = findClearing(terrain);
    const trees = [];
    const trunks = new Map();
    if (k.loadSprite) {
        k.loadSprite("stumps", "./sprites/camp/stumps.png", { sliceX: 12 });
    }
    const width = terrain[0].length;
    const height = terrain.length;
    const reserved = new Uint8Array(width * height);

    const targetCount = Math.round(width * height * 0.0163);
    for (let i = 0; i < (width * height) / 10 && trees.length < targetCount; i++) {
        const x = Math.floor(random() * width);
        const y = Math.floor(random() * height);
        if (Math.abs(x - clearing.col) <= 7 && y >= clearing.row - 7 && y <= clearing.row + 5) continue;
        if (terrain[y][x] !== "grass" || reserved[y * width + x]) continue;

        if (waterWithin(terrain, x, y, SHORE_CLEARANCE)) continue;

        const biome = biomeAt(terrain, x, y);
        if (random() >= biome.density) continue;
        const name = biome.species[Math.floor(random() * biome.species.length)];
        const pos = k.vec2((x + 0.5) * TILE_SIZE, (y + 1) * TILE_SIZE);
        const form = Math.floor(random() * treeForms.length);
        const sprite = name + treeForms[form];
        const stumpFrame = ["oak", "spruce", "birch", "rowan"].indexOf(name) * 3 + form;
        const tree = {
            sprite,
            logs: logYields[name][form],
            pos,
            col: x,
            row: y,
            stumpFrame,
            phase: x / 13 + y / 23 + random() * 0.6,
        };
        trunks.set(y * width + x, tree);
        trees.push(tree);

        // Keep trunks at least four tiles apart on one axis.
        for (let row = Math.max(0, y - 3); row <= Math.min(height - 1, y + 3); row++) {
            reserved.fill(1, row * width + Math.max(0, x - 3), row * width + Math.min(width, x + 4));
        }
    }
    trees.sort((a, b) => a.pos.y - b.pos.y);

    function drawWithCreatures(creatures, drawCreature) {
        let next = 0;
        const top = k.toWorld(k.vec2(0, 0));
        const bottom = k.toWorld(k.vec2(k.width(), k.height()));
        const wind = clock.time * 1.5;
        const showSway = TILE_SIZE * k.getCamScale().x >= 8;
        for (const tree of trees) {
            const { x, y } = tree.pos;
            // Allow space for the largest crown and its tilt.
            if (y > bottom.y + 100) break;
            if (y < top.y - 2 || x < top.x - 61 || x > bottom.x + 61) continue;
            // The lower set of feet belongs in front.
            while (next < creatures.length && y > creatures[next].y) {
                drawCreature(creatures[next++]);
            }
            if (tree.cut) {
                k.drawSprite({ sprite: "stumps", frame: tree.stumpFrame, pos: tree.pos, anchor: "bot" });
                continue;
            }
            const angle = showSway ? Math.sin(wind + tree.phase) * 1.5 : 0;
            k.drawSprite({ sprite: tree.sprite, pos: tree.pos, anchor: "bot", angle });
        }
        while (next < creatures.length) drawCreature(creatures[next++]);
    }
    return {
        clearing,
        treeAt: (c, r) => trunks.get(r * width + c),
        hasTree: (col, row) => trunks.has(row * width + col),
        drawWithCreatures,
    };
}
