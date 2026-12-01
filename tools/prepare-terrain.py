"""Rebuild the map-shaped art from the approved terrain sheet. Requires Pillow."""
from itertools import product
from pathlib import Path
import json
import math
from PIL import Image

folder = Path(__file__).resolve().parents[1] / "public" / "sprites"
sheet = Image.open(folder / "terrain.png").convert("RGB")
atlas = json.loads((folder / "terrain.json").read_text())
lands = ["grass", "dirt", "sand"]
size = 16


def contact_colors(a, b):
    rect = atlas[lands[a] + "-" + lands[b]]
    crop = sheet.crop((rect["x"], rect["y"], rect["x"] + rect["width"], rect["y"] + rect["height"]))
    def side(color):
        r, g, _ = color
        if a == 0:
            return a if g > r else b
        return a if r < 162 else b
    colors = []
    for y in range(crop.height - 1):
        for x in range(crop.width - 1):
            here = crop.getpixel((x, y))
            for neighbor in [crop.getpixel((x+1, y)), crop.getpixel((x, y+1))]:
                if side(here) != side(neighbor):
                    colors.extend([here, neighbor])
    return colors


contacts = {(a, b): contact_colors(a, b) for a, b in [(0, 1), (0, 2), (1, 2)]}


def corner_weights(x, y):
    # Keep adjacent edges continuous, with a little irregularity in each border.
    u = (x + 0.5) / size
    v = (y + 0.5) / size
    u += 0.055 * math.sin(math.pi * u) * math.cos(2 * math.pi * v)
    v += 0.065 * math.sin(math.pi * v) * math.sin(2 * math.pi * u)
    return [(1-u)*(1-v), u*(1-v), (1-u)*v, u*v]


pixels = [(x, y, corner_weights(x, y)) for y in range(size) for x in range(size)]

# Each shape names four tile centers: northwest, northeast, southwest, southeast.
shapes = Image.new("RGB", (256, 256))
for index, corners in enumerate(product(range(4), repeat=4)):
    for x, y, weights in pixels:
        scores = [0.0] * 4
        for material, weight in zip(corners, weights):
            scores[material] += weight
        # The water contour must agree with the animated bank at three-way junctions.
        material = 3 if scores[3] >= 0.5 else max(range(3), key=scores.__getitem__)
        color = (material * 85,) * 3
        first, second = sorted(range(3), key=scores.__getitem__, reverse=True)[:2]
        if scores[3] < 0.2 and scores[first] - scores[second] < 0.16:
            fringe = contacts[tuple(sorted((first, second)))]
            color = fringe[(x * 37 + y * 53) % len(fringe)]
        shapes.putpixel((index % 16 * size + x, index // 16 * size + y), color)
shapes.save(folder / "terrain-shapes.png")

# Read a vertical color profile through the wet bank in each approved frame.
banks = Image.new("RGBA", (18 * size, 3 * 14 * size))
for land_id, land in enumerate(lands):
    strip = atlas[land + "-water"]
    wet_colors = [
        ["557f40", "648e44", "729d4a"],
        ["664939", "73513e", "805b42"],
        ["aa936b", "b69e70", "c5ab76"],
    ][land_id]
    wet_colors = {tuple(bytes.fromhex(color)) for color in wet_colors}
    shore = {}
    for col in range(17, 35):
        wet_land = []
        for frame in range(18):
            for row in range(strip["height"]):
                color = sheet.getpixel((strip["x"] + frame * 54 + col, strip["y"] + row))
                if color in wet_colors:
                    wet_land.append(row)
        shore[col] = max(wet_land, default=17) + 1

    for mask in range(1, 15):
        for x, y, weights in pixels:
            wet = sum(w for i, w in enumerate(weights) if mask & (1 << i))
            depth = (wet - 0.5) * 19
            opacity = min(1, (depth + 4) / 2, (9.5 - depth) / 3)
            if opacity <= 0:
                continue
            col = 18 + abs((x + y) % 16 - 8)
            row = max(0, min(35, round(shore[col] + depth)))
            for frame in range(18):
                rgb = sheet.getpixel((strip["x"] + frame * 54 + col, strip["y"] + row))
                banks.putpixel((frame * size + x, (land_id * 14 + mask - 1) * size + y),
                               (*rgb, round(255 * opacity)))
banks.save(folder / "terrain-banks.png")
