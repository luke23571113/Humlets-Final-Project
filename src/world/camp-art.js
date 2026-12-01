import { TILE_SIZE } from "../terrain-layout.js";

const facingRow = { down: 0, left: 1, right: 1, up: 2 };

export function addCampArt(k, camp, clock) {
    const path = "./sprites/camp/";
    k.loadSprite("fire", path + "campfire-strip.png", { sliceX: 8 });
    k.loadSprite("sticks", path + "forage-atlas.png", { sliceX: 3, sliceY: 4 });
    k.loadSprite("supplies", path + "starter-supplies.png");
    k.loadSprite("first-tent", path + "tent-south.png");
    k.loadSprite("second-tent", path + "tent-east.png");

    k.loadSprite("cabin", path + "cabins.png", { sliceX: 2 });
    k.loadSprite("storehouse", path + "sheds.png", { sliceX: 2 });
    k.loadSprite("hearth", path + "hearth.png", { sliceX: 8 });
    k.loadSprite("people-actions", path + "human-actions.png", { sliceX: 5, sliceY: 30 });

    function prop(tile, sprite, size = 1, frame = 0, height = size) {
        return {
            sprite,
            frame,
            x: (tile.col + size / 2) * TILE_SIZE,
            y: (tile.row + height) * TILE_SIZE,
        };
    }
    return function campSprites() {
        const store = camp.storage;
        const sprites = [
            prop(store, store.level === 1 ? "supplies" : "storehouse", store.w, 0, store.h),
        ];
        if (camp.project.item === "sticks" && camp.project.delivered && !camp.project.complete)
            sprites.push(prop(camp.site, "sticks", 1, 8));
        sprites.push(
            prop(
                camp.fire,
                camp.level === 1 ? "fire" : "hearth",
                camp.fire.w,
                Math.floor(clock.time / 0.11) % 8,
            ),
        );
        camp.tents.forEach((tent, i) => {
            if (tent.level === 1) sprites.push(prop(tent, i ? "second-tent" : "first-tent", 2));
            else {
                const frame = tent.row > camp.center.row ? 1 : 0;
                sprites.push({
                    ...prop(tent, "cabin", tent.w, frame, tent.h),
                    flipX: tent.col < camp.center.col,
                });
            }
        });
        for (const human of camp.humans) {
            const state = human.state;
            const view = facingRow[state.facing];
            let action = 0;
            if (state.fight) action = 3;
            else if (state.action === "Chopping") action = 4;
            else if (state.next) action = 1;
            else if (state.action === "Tracking game") action = 3;
            else if (state.action.startsWith("Gather ")) action = 2;
            const beat = Math.floor(clock.time * 4) % 2;
            // Each action has three views, two poses, and five people.
            const frame = ((action * 3 + view) * 2 + beat) * 5 + state.variant;
            sprites.push({
                ...human.position(),
                sprite: "people-actions",
                frame,
                flipX: state.facing === "right",
            });
        }
        return sprites;
    };
}

export function drawConstructionSite(k, site) {
    if (site.complete) return;
    const pixel = 1 / k.getCamScale().x;
    const width = Math.min(site.w * TILE_SIZE, 24 * pixel);
    const x = (site.col + site.w / 2) * TILE_SIZE - width / 2;
    const y = site.row * TILE_SIZE - 7 * pixel;
    k.drawRect({ pos: k.vec2(x, y), width, height: 3 * pixel, color: k.rgb(37, 70, 94), opacity: 0.85 });
    if (site.progress() > 0)
        k.drawRect({
            pos: k.vec2(x, y),
            width: width * site.progress(),
            height: 3 * pixel,
            color: k.rgb(108, 187, 245),
        });
    k.drawRect({
        pos: k.vec2(site.col * TILE_SIZE, site.row * TILE_SIZE),
        width: site.w * TILE_SIZE,
        height: site.h * TILE_SIZE,
        fill: false,
        outline: { color: k.rgb(65, 160, 255), width: 2 / k.getCamScale().x },
    });
}
