// This order matches the four materials in the prepared shape sheet.
export const MATERIALS = ["grass", "dirt", "sand", "water"];
export const TILE_SIZE = 16;
const HALF = TILE_SIZE / 2;

// Each corner uses its four neighboring cells to pick one of 256 painted shapes.
export function createLayout(terrain) {
    const rows = terrain.length;
    const cols = terrain[0].length;
    const shapes = Array.from({ length: rows + 1 }, () => new Uint8Array(cols + 1));

    function idAt(x, y) {
        const row = Math.max(0, Math.min(rows - 1, y));
        const col = Math.max(0, Math.min(cols - 1, x));
        return MATERIALS.indexOf(terrain[row][col]);
    }

    function updateCorner(x, y) {
        const top = idAt(x - 1, y - 1) * 4 + idAt(x, y - 1);
        const bottom = idAt(x - 1, y) * 4 + idAt(x, y);
        shapes[y][x] = top * 16 + bottom;
    }
    for (let y = 0; y <= rows; y++) {
        for (let x = 0; x <= cols; x++) updateCorner(x, y);
    }

    // A strip contains the 18 tide frames for one shoreline shape and material.
    const strips = Array.from({ length: 256 }, (_, shape) => {
        // Read the four material IDs in the same order as updateCorner.
        const corners = [
            Math.floor(shape / 64),
            Math.floor(shape / 16) % 4,
            Math.floor(shape / 4) % 4,
            shape % 4,
        ];
        const counts = [0, 0, 0];
        let water = 0;
        corners.forEach((id, i) => {
            if (id === 3) water += 2 ** i;
            else counts[id]++;
        });
        if (water === 0 || water === 15) return -1;
        return counts.indexOf(Math.max(...counts)) * 14 + water - 1;
    });

    function forEachBank(left, top, right, bottom, draw) {
        const x0 = Math.max(0, Math.floor((left + HALF) / TILE_SIZE));
        const x1 = Math.min(cols + 1, Math.ceil((right + HALF) / TILE_SIZE));
        const y0 = Math.max(0, Math.floor((top + HALF) / TILE_SIZE));
        const y1 = Math.min(rows + 1, Math.ceil((bottom + HALF) / TILE_SIZE));
        for (let y = y0; y < y1; y++) {
            for (let x = x0; x < x1; x++) {
                const strip = strips[shapes[y][x]];
                if (strip >= 0) draw(strip, x * TILE_SIZE - HALF, y * TILE_SIZE - HALF);
            }
        }
    }
    return { shapes, updateCorner, forEachBank };
}
