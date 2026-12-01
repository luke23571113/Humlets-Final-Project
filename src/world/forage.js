import { seededRandom } from "./random.js";
import { TILE_SIZE } from "../terrain-layout.js";

const items = [
    "berries",
    "berries",
    "berries",
    "herbs",
    "herbs",
    "mushrooms",
    "sticks",
    "sticks",
    "sticks",
    "pebbles",
    "stone",
    "flint",
];

export function createForage(terrain, trees, camp) {
    const random = seededRandom(215);
    const rows = terrain.map(() => new Map());
    function plant(col, row, frame) {
        if (camp.blocks(col, row)) return;
        const amount = 6 + Math.floor(random() * 7);
        rows[row].set(col, {
            col,
            row,
            frame,
            item: items[frame],
            amount,
            maximum: amount,
            owner: null,
        });
    }
    for (let row = 0; row < terrain.length; row++) {
        for (let col = 0; col < terrain[row].length; col++) {
            if (terrain[row][col] !== "grass" || trees.hasTree(col, row) || random() > 0.13) continue;
            if (Math.abs(col - camp.center.col) <= 3 && Math.abs(row - camp.center.row) <= 3) continue;
            plant(col, row, Math.floor(random() * items.length));
        }
    }
    for (const [dx, dy, frame] of [
        [-5, 1, 6],
        [5, 2, 7],
        [-4, -3, 1],
        [4, 3, 0],
    ]) {
        plant(camp.center.col + dx, camp.center.row + dy, frame);
    }
    const growing = new Set();
    function harvest(patch) {
        const count = Math.min(4, patch.amount);
        patch.amount -= count;
        if (!patch.amount && patch.frame < 6) {
            patch.regrowth = 300;
            growing.add(patch);
        }
        return count;
    }
    function remove(col, row) {
        const patches = rows[row];
        if (!patches) return;
        growing.delete(patches.get(col));
        patches.delete(col);
    }
    function update(dt) {
        for (const p of growing) {
            p.regrowth -= dt;
            if (p.regrowth <= 0) {
                p.amount = p.maximum;
                growing.delete(p);
            }
        }
    }
    function draw(k) {
        const top = k.toWorld(k.vec2(0, 0)),
            bottom = k.toWorld(k.vec2(k.width(), k.height()));
        const left = Math.floor(top.x / TILE_SIZE),
            right = Math.ceil(bottom.x / TILE_SIZE);
        for (
            let r = Math.max(0, Math.floor(top.y / TILE_SIZE));
            r < Math.min(rows.length, Math.ceil(bottom.y / TILE_SIZE));
            r++
        ) {
            for (const p of rows[r].values()) {
                if (!p.amount || p.col < left || p.col > right) continue;
                k.drawSprite({
                    sprite: "sticks",
                    frame: p.frame,
                    pos: k.vec2(p.col * TILE_SIZE, r * TILE_SIZE),
                });
            }
        }
    }
    function at(col, row) {
        const patches = rows[row];
        if (patches) return patches.get(col);
    }
    return { at, harvest, remove, update, draw };
}
