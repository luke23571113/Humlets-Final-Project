import { terrainAt } from "../terrain-types.js";
// Find a clearing east of the river fork so the opening camp is always on land.
export function findClearing(terrain) {
    const cx = Math.floor(terrain[0].length * 0.64);
    const cy = Math.floor(terrain.length / 2);
    for (let radius = 0; radius < Math.max(terrain.length, terrain[0].length); radius++) {
        for (let y = -radius; y <= radius; y++) {
            for (let x = -radius; x <= radius; x++) {
                if (Math.max(Math.abs(x), Math.abs(y)) !== radius) continue;
                const col = cx + x,
                    row = cy + y;
                let clear = true;
                for (let r = row - 7; clear && r <= row + 5; r++) {
                    for (let c = col - 7; c <= col + 7; c++) {
                        if (terrainAt(terrain, c, r) !== "grass") {
                            clear = false;
                            break;
                        }
                    }
                }
                if (clear) return { col, row };
            }
        }
    }
    throw new Error("No clearing for the opening camp.");
}
