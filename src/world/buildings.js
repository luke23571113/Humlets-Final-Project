import { terrainAt } from "../terrain-types.js";
import { route } from "./route.js";

const plans = {
    tent: { label: "New tent", w: 2, h: 2, item: "sticks", cost: 12, rope: 0 },
    hearth: { label: "Level 2 campfire", w: 3, h: 3, item: "sticks", cost: 10, rope: 0 },
    cabin: { label: "Wooden house", w: 3, h: 3, item: "logs", cost: 16, rope: 2 },
    storehouse: { label: "Roofed storage", w: 3, h: 3, item: "logs", cost: 20, rope: 2 },
};

export function distanceTo(rect, col, row) {
    const dx = Math.max(rect.col - col, 0, col - rect.col - rect.w + 1);
    const dy = Math.max(rect.row - row, 0, row - rect.row - rect.h + 1);
    return dx + dy;
}

export function addBuildings(camp) {
    const { center, fire, storage, tents, terrain, trees, stock } = camp;
    const firstSite = { col: center.col + 5, row: center.row - 1 };
    const buildings = [fire, storage, ...tents];
    const residents = (tent) => camp.humans.filter((h) => h.home === tent);
    function occupiedHomes() {
        let count = 0;
        for (const tent of tents) {
            if (residents(tent).length > 0) count++;
        }
        return count;
    }

    function describe(building) {
        building.info = () => {
            const rows = { Level: building.level, Footprint: building.w + " × " + building.h };
            if (building === storage) Object.assign(rows, stock);
            else if (building === fire)
                rows["Occupied homes"] = occupiedHomes();
            else {
                const people = residents(building);
                rows.Beds = people.length + " / " + building.beds;
                const names = [];
                for (const person of people) names.push(person.state.name);
                rows.Residents = names.join(", ") || "Vacant";
            }
            return { title: building.label, rows };
        };
    }
    buildings.forEach(describe);
    function plan(kind, tile, building) {
        const project = {
            ...plans[kind],
            col: tile.col,
            row: tile.row,
            kind,
            building,
            delivered: 0,
            work: 0,
            complete: false,
        };
        project.progress = () => (project.delivered + project.work) / (project.cost + 5);
        project.info = () => {
            const rows = {
                Status: project.complete ? "Complete" : "Planned construction",
                Materials: project.delivered + " / " + project.cost + " " + project.item,
            };
            if (project.rope) {
                const available = Math.min(stock.rope, project.rope);
                rows.Bindings = project.complete
                    ? "Installed"
                    : available + " / " + project.rope + " rope in storage";
            }
            rows.Construction = Math.round(project.progress() * 100) + "%";
            rows.Footprint = project.w + " × " + project.h;
            return { title: project.label, rows };
        };
        camp.project = project;
        camp.site = project;
        return project;
    }
    plan("tent", firstSite);
    function buildingAt(c, r) {
        if (!camp.project.complete && distanceTo(camp.site, c, r) === 0) return camp.project;
        return buildings.find((building) => distanceTo(building, c, r) === 0);
    }
    function build(amount) {
        const project = camp.project;
        if (project.complete || project.delivered < project.cost || stock.rope < project.rope) return;
        project.work = Math.min(5, project.work + amount);
        if (project.work < 5) return;
        stock.rope -= project.rope;
        project.complete = true;
        const building = project.building ?? { beds: 4 };
        Object.assign(building, {
            col: project.col,
            row: project.row,
            w: project.w,
            h: project.h,
            label: project.kind === "tent" ? "Tent" : project.label,
            level: project.kind === "tent" ? 1 : 2,
        });
        if (project.kind === "tent") {
            tents.push(building);
            buildings.push(building);
            describe(building);
        }
        if (project.kind === "cabin") building.beds = 6;
        if (project.kind === "hearth") camp.level = 2;
    }
    function clear(kind, col, row, old) {
        const { w, h } = kind === "tent" ? plans.cabin : plans[kind];
        for (let r = row; r < row + h; r++) {
            for (let c = col; c < col + w; c++) {
                if (old && distanceTo(old, c, r) === 0) continue;
                if (terrainAt(terrain, c, r) !== "grass" || !camp.open(c, r)) return false;
            }
        }
        return true;
    }
    function finalFootprint(building) {
        if (building === fire) return { col: center.col - 1, row: center.row - 1, w: 3, h: 3 };
        if (building === storage && building.level === 1)
            return {
                col: building.col,
                row: building.row - 2,
                w: plans.storehouse.w,
                h: plans.storehouse.h,
            };
        if (tents.includes(building)) return { ...building, w: plans.cabin.w, h: plans.cabin.h };
        return building;
    }
    function reserve(kind, col, row, old) {
        if (!clear(kind, col, row, old)) return false;
        const rect = { ...plans[kind], col, row };
        const plotSize = kind === "tent" ? plans.cabin : rect;
        // Keep two clear tiles between the finished building rectangles.
        for (const building of buildings) {
            if (building === old) continue;
            const plot = finalFootprint(building);
            const gapX = Math.max(plot.col - col - plotSize.w, col - plot.col - plot.w);
            const gapY = Math.max(plot.row - row - plotSize.h, row - plot.row - plot.h);
            if (Math.max(gapX, gapY) < 2) return false;
        }
        // Check the route with the finished footprint already blocked.
        const walkable = (c, r) =>
            terrainAt(terrain, c, r) &&
            terrain[r][c] !== "water" &&
            !trees.hasTree(c, r) &&
            !buildingAt(c, r) &&
            distanceTo(rect, c, r) > 0;
        const worker = camp.humans.find((h) => h.state.role === "Worker" && !h.state.maturity);
        if (
            !worker ||
            !route(worker.state, (c, r) => distanceTo(rect, c, r) === 1, walkable, terrain[0].length)
        )
            return false;
        plan(kind, rect, old);
        for (let r = row; r < row + rect.h; r++) {
            for (let c = col; c < col + rect.w; c++) camp.forage.remove(c, r);
        }
        return true;
    }
    function nextProject() {
        if (!camp.project.complete) return;
        const occupied = occupiedHomes();
        if (camp.level === 1 && occupied >= 3) {
            reserve("hearth", center.col - 1, center.row - 1, fire);
            return;
        }
        if (camp.level === 2) {
            const tent = tents.find((t) => t.level === 1);
            if (tent && reserve("cabin", tent.col, tent.row, tent)) return;
            if (storage.level === 1) {
                if (reserve("storehouse", storage.col, storage.row - 2, storage)) return;
            }
        }
        if (camp.humans.length < camp.capacity() - 1) return;
        for (let radius = 7; radius <= 27; radius += 4) {
            for (let i = 0; i < 16; i++) {
                const angle = ((i + tents.length * 5) * Math.PI) / 8;
                const col = center.col + Math.round(radius * Math.cos(angle));
                const row = center.row + Math.round(radius * Math.sin(angle));
                if (reserve("tent", col, row)) return;
            }
        }
    }
    function capacity() {
        let beds = 0;
        for (const tent of tents) beds += tent.beds;
        return beds;
    }
    Object.assign(camp, {
        buildingAt,
        build,
        nextProject,
        blocks: (c, r) => Boolean(buildingAt(c, r)),
        besideSite: (c, r) => distanceTo(camp.site, c, r) === 1,
        capacity,
        availableHome: () => tents.find((t) => residents(t).length < t.beds),
    });
}
