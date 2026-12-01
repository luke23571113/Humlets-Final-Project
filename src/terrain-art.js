import { TERRAIN_TYPES, terrainAt } from "./terrain-types.js";
import { createLayout, MATERIALS, TILE_SIZE } from "./terrain-layout.js";

const CHUNK = 512;
const ROOT = "./sprites/";

async function readImage(name) {
    const image = new Image();
    image.src = ROOT + name;
    await image.decode();
    return image;
}

function canvas(width, height) {
    const surface = document.createElement("canvas");
    surface.width = width;
    surface.height = height;
    return surface.getContext("2d");
}

function pixels(image, x, y, width, height) {
    const ctx = canvas(width, height);
    ctx.drawImage(image, x, y, width, height, 0, 0, width, height);
    return new Uint32Array(ctx.getImageData(0, 0, width, height).data.buffer);
}

function mirror(value, size) {
    const offset = value % (2 * size);
    return offset < size ? offset : 2 * size - 1 - offset;
}

export async function prepareTerrain(k, terrain) {
    const [sheet, masks, bankImage, atlas] = await Promise.all([
        readImage("terrain.png"),
        readImage("terrain-shapes.png"),
        readImage("terrain-banks.png"),
        fetch(ROOT + "terrain.json").then((response) => response.json()),
    ]);
    const surfaces = MATERIALS.map((name) => {
        const rect = atlas[name + "-material"];
        return pixels(sheet, rect.x, rect.y, rect.width, rect.height);
    });
    const shapePixels = pixels(masks, 0, 0, masks.width, masks.height);
    // One pixel per tile keeps the plain map cheap to draw at any zoom.
    const plain = canvas(terrain[0].length, terrain.length);
    const mapPixels = plain.createImageData(plain.canvas.width, plain.canvas.height);
    const colorTiles = MATERIALS.map((material) => [...TERRAIN_TYPES[material].color, 255]);
    for (let row = 0; row < terrain.length; row++) {
        for (let col = 0; col < terrain[row].length; col++) {
            const offset = (row * plain.canvas.width + col) * 4;
            mapPixels.data.set(colorTiles[MATERIALS.indexOf(terrain[row][col])], offset);
        }
    }
    plain.putImageData(mapPixels, 0, 0);
    const colors = k.loadSprite(null, plain.canvas, { singular: true });
    const pixel = canvas(1, 1);
    const layout = createLayout(terrain);
    const width = terrain[0].length * TILE_SIZE;
    const height = terrain.length * TILE_SIZE;
    const chunks = [];
    const mid = canvas(Math.ceil(width / 2), Math.ceil(height / 2));
    const far = canvas(Math.ceil(width / 4), Math.ceil(height / 4));
    mid.imageSmoothingQuality = far.imageSmoothingQuality = "high";
    const bankSprite = k.loadSprite(null, bankImage, { sliceX: 18, sliceY: 42 });

    // Sample in world coordinates so textures meet across chunk boundaries.
    const drift = (n) => Math.round(32 + 18 * Math.sin(n / 61) + 12 * Math.sin(n / 107));
    const xShift = Array.from({ length: height }, (_, y) => drift(y));
    const yShift = Array.from({ length: width }, (_, x) => drift(x));
    const texX = Array.from({ length: width + 64 }, (_, x) => mirror(x, 128));
    const texY = Array.from({ length: height + 64 }, (_, y) => mirror(y, 96) * 128);
    // Startup and painting use the same pixel routine, with different bounds.
    function groundPatch(left, top, w, h) {
        const ctx = canvas(w, h);
        const ground = ctx.createImageData(w, h);
        const output = new Uint32Array(ground.data.buffer);
        for (let y = 0; y < h; y++) {
            const worldY = top + y;
            const artY = worldY + 8;
            const line = layout.shapes[Math.floor(artY / 16)];
            for (let x = 0; x < w; x++) {
                const worldX = left + x;
                const artX = worldX + 8;
                const shape = line[Math.floor(artX / 16)];
                const sx = (shape % 16) * 16 + (artX % 16);
                const sy = Math.floor(shape / 16) * 16 + (artY % 16);
                const mask = shapePixels[sy * 256 + sx];
                const red = mask & 255;
                const green = (mask >>> 8) & 255;
                // Colored mask pixels carry the approved grass or grit fringe.
                const sample = texY[worldY + yShift[worldX]] + texX[worldX + xShift[worldY]];
                output[y * w + x] = red === green ? surfaces[red / 85][sample] : mask;
            }
        }
        ctx.putImageData(ground, 0, 0);
        return ctx;
    }

    function addStillBanks(ctx, left, top) {
        const { width, height } = ctx.canvas;
        layout.forEachBank(left, top, left + width, top + height, (strip, x, y) => {
            ctx.drawImage(bankImage, 0, strip * 16, 16, 16, x - left, y - top, 16, 16);
        });
    }

    function copyOverview(ctx, left, top, overview, scale) {
        const { width, height } = ctx.canvas;
        overview.drawImage(ctx.canvas, left / scale, top / scale, width / scale, height / scale);
    }

    for (let top = 0; top < height; top += CHUNK) {
        for (let left = 0; left < width; left += CHUNK) {
            const w = Math.min(CHUNK, width - left);
            const h = Math.min(CHUNK, height - top);
            const ctx = groundPatch(left, top, w, h);
            const sprite = k.loadSprite(null, ctx.canvas, { singular: true });
            chunks.push({ pos: k.vec2(left, top), w, h, sprite });
            addStillBanks(ctx, left, top);
            copyOverview(ctx, left, top, mid, 2);
            copyOverview(ctx, left, top, far, 4);
        }
    }
    const midSprite = k.loadSprite(null, mid.canvas, { singular: true });
    const farSprite = k.loadSprite(null, far.canvas, { singular: true });

    function paint(col, row, material) {
        if (!MATERIALS.includes(material) || terrainAt(terrain, col, row) === undefined) return;
        if (terrain[row][col] === material) return;
        terrain[row][col] = material;
        pixel.fillStyle = `rgb(${TERRAIN_TYPES[material].color.join(",")})`;
        pixel.fillRect(0, 0, 1, 1);
        colors.data.tex.update(pixel.canvas, col, row);
        for (const y of [row, row + 1]) {
            for (const x of [col, col + 1]) layout.updateCorner(x, y);
        }

        // The four changed corners cover at most 32 × 32 world pixels.
        const left = Math.max(0, col * TILE_SIZE - 8);
        const top = Math.max(0, row * TILE_SIZE - 8);
        const right = Math.min(width, col * TILE_SIZE + 24);
        const bottom = Math.min(height, row * TILE_SIZE + 24);
        for (const chunk of chunks) {
            const x = Math.max(left, chunk.pos.x);
            const y = Math.max(top, chunk.pos.y);
            const w = Math.min(right, chunk.pos.x + chunk.w) - x;
            const h = Math.min(bottom, chunk.pos.y + chunk.h) - y;
            if (w <= 0 || h <= 0) continue;

            const patch = groundPatch(x, y, w, h);
            chunk.sprite.data.tex.update(patch.canvas, x - chunk.pos.x, y - chunk.pos.y);
            addStillBanks(patch, x, y);
            for (const [scale, sprite] of [
                [2, midSprite],
                [4, farSprite],
            ]) {
                const small = canvas(w / scale, h / scale);
                small.imageSmoothingQuality = "high";
                copyOverview(patch, 0, 0, small, scale);
                sprite.data.tex.update(small.canvas, x / scale, y / scale);
            }
        }
    }

    return {
        chunks,
        colors,
        bankSprite,
        width,
        height,
        mid: midSprite,
        far: farSprite,
        forEachBank: layout.forEachBank,
        paint,
    };
}
