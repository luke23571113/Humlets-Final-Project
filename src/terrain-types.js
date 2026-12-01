// walkSpeedPercent is relative to the usual speed. Zero blocks walking onto the tile.
export const TERRAIN_TYPES = {
    grass: { color: [102, 170, 70], description: "Ground covered in grass.", walkSpeedPercent: 100 },
    dirt: { color: [132, 90, 62], description: "Firm, exposed soil.", walkSpeedPercent: 80 },
    sand: {
        color: [221, 192, 128],
        description: "Loose sand that slows a walker.",
        walkSpeedPercent: 50,
    },
    water: {
        color: [54, 126, 180],
        description: "Open water that blocks walking.",
        walkSpeedPercent: 0,
    },
};

// At the edge of the map, a neighboring row may be missing.
export function terrainAt(terrain, col, row) {
    const tiles = terrain[row];
    if (tiles) return tiles[col];
}
