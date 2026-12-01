const steps = [
    [0, 1],
    [-1, 0],
    [0, -1],
    [1, 0],
];

// Follow the saved parents back to the first step.
function pathTo(tile) {
    const path = [];
    while (tile.parent) {
        path.push({ col: tile.col, row: tile.row });
        tile = tile.parent;
    }
    return path.reverse();
}

// A short breadth-first search finds the nearest reachable job.
export function route(state, matches, open, width) {
    const queue = [{ col: state.col, row: state.row, parent: null }];
    const seen = new Set([state.row * width + state.col]);
    for (let i = 0; i < queue.length && i < 1800; i++) {
        const tile = queue[i];
        const target = matches(tile.col, tile.row);
        if (target) return { target, path: pathTo(tile) };
        for (const [dx, dy] of steps) {
            const col = tile.col + dx,
                row = tile.row + dy;
            const key = row * width + col;
            if (seen.has(key) || !open(col, row)) continue;
            seen.add(key);
            queue.push({ col, row, parent: tile });
        }
    }
}

// Pursuit explores toward a known target first, including on long hunts.
export function approach(state, target, open, width, reach = 1.5) {
    const distance = (c, r) => Math.hypot(c - target.col, r - target.row);
    const queue = [{ col: state.col, row: state.row, parent: null, score: 0 }];
    const seen = new Set([state.row * width + state.col]);
    for (let i = 0; queue.length && i < 1000; i++) {
        const tile = queue.pop();
        if (distance(tile.col, tile.row) <= reach) return pathTo(tile);
        for (const [dx, dy] of steps) {
            const col = tile.col + dx,
                row = tile.row + dy;
            const key = row * width + col;
            if (seen.has(key) || !open(col, row)) continue;
            seen.add(key);
            queue.push({ col, row, parent: tile, score: distance(col, row) });
        }
        // The nearest candidate goes last because pop() takes the last tile.
        queue.sort((a, b) => b.score - a.score);
    }
}
