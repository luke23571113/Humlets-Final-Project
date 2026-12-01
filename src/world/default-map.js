import { seededRandom } from "./random.js";

const MAP_SIZE = 256;

// Repeat the same patch sizes and positions on each visit.
function scatterDirt(terrain) {
    const random = seededRandom(73);

    for (let patch = 0; patch < 48; patch++) {
        const x = random() * MAP_SIZE;
        const y = random() * MAP_SIZE;
        const width = 3 + random() * 4;
        const height = 2 + random() * 2;
        const lean = random() - 0.5;

        for (
            let row = Math.max(0, Math.ceil(y - height));
            row <= Math.min(MAP_SIZE - 1, y + height);
            row++
        ) {
            const offset = (row - y) / height;
            const radius = width * Math.sqrt(1 - offset * offset);
            const center = x + (row - y) * lean;
            terrain[row].fill(
                "dirt",
                Math.max(0, Math.ceil(center - radius)),
                Math.floor(center + radius) + 1,
            );
        }
    }
}

function carveRiver(terrain) {
    const forkColumn = 120;
    const forkRow = 128;

    for (let col = 0; col < MAP_SIZE; col++) {
        const distance = col - forkColumn;
        const bend = Math.sin(distance / 16);
        const channels = [];

        if (distance <= 0) {
            channels.push([forkRow + 10 * Math.sin(distance / 25), 8 + bend]);
        } else {
            // Start both branches inside the mouth of the main channel.
            channels.push([forkRow - 3 - distance * 0.66 - 5 * bend, 5]);
            channels.push([forkRow + 3 + distance * 0.58 + 4 * Math.sin(distance / 11), 5]);
        }

        // Finish both banks before painting the water through the fork.
        for (const ground of ["sand", "water"]) {
            const bank = ground === "sand" ? 2 + bend : 0;
            for (const [center, radius] of channels) {
                const top = Math.max(0, Math.ceil(center - radius - bank));
                const bottom = Math.min(MAP_SIZE - 1, Math.floor(center + radius + bank));
                for (let row = top; row <= bottom; row++) {
                    terrain[row][col] = ground;
                }
            }
        }
    }
}

function addLake(terrain, x, y, rowWidths, sandyShore = false) {
    // Each width describes one row of water, centered on x.
    for (const [offset, width] of rowWidths.entries()) {
        const left = x - Math.floor(width / 2);
        terrain[y + offset].fill("water", left, left + width);
    }
    if (sandyShore) terrain[y + rowWidths.length].fill("sand", x - 1, x + 2);
}

export function createDefaultMap() {
    const terrain = Array.from({ length: MAP_SIZE }, () => Array(MAP_SIZE).fill("grass"));
    scatterDirt(terrain);
    carveRiver(terrain);
    addLake(terrain, 45, 54, [4, 8, 10, 11, 9, 6, 3], true);
    addLake(terrain, 175, 35, [3, 6, 7, 6, 4]);
    addLake(terrain, 202, 123, [3, 7, 9, 11, 10, 7, 4]);
    addLake(terrain, 60, 198, [3, 5, 7, 8, 7, 6, 3]);
    addLake(terrain, 159, 219, [5, 9, 12, 11, 8, 4], true);
    return terrain;
}
