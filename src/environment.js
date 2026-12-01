import { prepareTerrain } from "./terrain-art.js";

import { TILE_SIZE } from "./terrain-layout.js";

export function addTerrain(k, terrain, clock, view) {
    const rows = terrain.length;
    const columns = terrain[0].length;
    let art;
    k.load(
        prepareTerrain(k, terrain).then((result) => {
            art = result;
        }),
    );

    k.onDraw(() => {
        if (!art) return;
        const topLeft = k.toWorld(k.vec2(0, 0));
        const bottomRight = k.toWorld(k.vec2(k.width(), k.height()));
        const tilePixels = TILE_SIZE * k.getCamScale().x;
        if (view.colorsOnly) {
            k.drawSprite({ sprite: art.colors, width: art.width, height: art.height });
        } else if (tilePixels < 12) {
            const overview = tilePixels < 8 ? art.far : art.mid;
            k.drawSprite({ sprite: overview, width: art.width, height: art.height });
        } else {
            drawDetailedTerrain(topLeft, bottomRight);
        }
        if (view.grid || k.debug.inspect) drawGrid(topLeft, bottomRight, tilePixels);
    });

    // Only draw the chunks and animated banks visible to the camera.
    function drawDetailedTerrain(topLeft, bottomRight) {
        for (const chunk of art.chunks) {
            const { x, y } = chunk.pos;
            if (x + chunk.w <= topLeft.x || x >= bottomRight.x) continue;
            if (y + chunk.h <= topLeft.y || y >= bottomRight.y) continue;
            k.drawSprite({ sprite: chunk.sprite, pos: chunk.pos });
        }
        const tide = Math.floor(clock.time * 10) % 18;
        art.forEachBank(topLeft.x, topLeft.y, bottomRight.x, bottomRight.y, (strip, x, y) => {
            k.drawSprite({ sprite: art.bankSprite, frame: strip * 18 + tide, pos: k.vec2(x, y) });
        });
    }

    function drawGrid(topLeft, bottomRight, tilePixels) {
        const firstCol = Math.max(0, Math.floor(topLeft.x / TILE_SIZE));
        const lastCol = Math.min(columns, Math.ceil(bottomRight.x / TILE_SIZE));
        const firstRow = Math.max(0, Math.floor(topLeft.y / TILE_SIZE));
        const lastRow = Math.min(rows, Math.ceil(bottomRight.y / TILE_SIZE));

        // Snap the inspection grid to screen pixels.
        const gridStart = k.toScreen(k.vec2(firstCol * TILE_SIZE, firstRow * TILE_SIZE));
        const left = Math.round(gridStart.x);
        const top = Math.round(gridStart.y);
        const right = Math.round(gridStart.x + (lastCol - firstCol) * tilePixels);
        const bottom = Math.round(gridStart.y + (lastRow - firstRow) * tilePixels);

        for (let col = firstCol; col <= lastCol; col++) {
            const x = Math.round(gridStart.x + (col - firstCol) * tilePixels);
            k.drawRect({
                pos: k.vec2(x, top),
                width: 1,
                height: bottom - top + 1,
                color: k.BLACK,
                fixed: true,
            });
        }
        for (let row = firstRow; row <= lastRow; row++) {
            const y = Math.round(gridStart.y + (row - firstRow) * tilePixels);
            k.drawRect({
                pos: k.vec2(left, y),
                width: right - left + 1,
                height: 1,
                color: k.BLACK,
                fixed: true,
            });
        }
    }
    function paintTile(col, row, material) {
        if (art) return art.paint(col, row, material);
    }
    return paintTile;
}
