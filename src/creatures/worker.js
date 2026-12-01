// A worker checks supplies again on arrival. Another worker may have used them.
export function tryWorkerJob(camp, state, start, beside) {
    const { stock, project, storage } = camp;

    function canMakeAxe() {
        return stock.sticks > 0 && stock.flint > 0 && stock.rope > 0;
    }

    function makeAxe() {
        if (!canMakeAxe()) return;
        stock.sticks--;
        stock.flint--;
        stock.rope--;
        state.axe = true;
    }

    function collectBuildingMaterials() {
        if (project !== camp.project || project.complete) return;
        const remaining = project.cost - project.delivered;
        const amount = Math.min(4, stock[project.item], remaining);
        if (amount === 0) return;
        state.shipment = { project, amount };
        stock[project.item] -= amount;
    }

    function adjacentTree(col, row) {
        for (const [dx, dy] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
        ]) {
            const tree = camp.trees.treeAt(col + dx, row + dy);
            if (tree && !tree.cut && !tree.owner) return tree;
        }
    }

    function chop(tree) {
        tree.cut = true;
        state.cargo.logs = tree.logs;
    }

    // Construction comes before cooking and making rope.
    let started = false;
    if (camp.level === 2 && !state.axe && canMakeAxe()) {
        started = start("Make a flint axe", "Crafting axe", beside(storage), makeAxe);
    } else if (!project.complete) {
        if (project.delivered === project.cost && stock.rope >= project.rope) {
            started = start(project.label, "Building", camp.besideSite, () => {
                if (project === camp.project) camp.build(1);
            });
        } else if (stock[project.item] > 0 && project.delivered < project.cost) {
            started = start(
                project.label,
                "Collecting " + project.item,
                beside(storage),
                collectBuildingMaterials,
            );
        } else if (
            project.item === "logs" &&
            state.axe &&
            stock.logs + project.delivered < project.cost
        ) {
            started = start("Supply logs", "Chop tree", adjacentTree, chop, true);
        }
    }
    if (started) return true;

    function cookMeat() {
        if (stock.meat === 0) return;
        stock.meat--;
        stock.meals += 2;
    }

    function twistRope() {
        if (stock.wool < 2) return;
        stock.wool -= 2;
        stock.rope++;
    }

    if (stock.meat > 0 && start("Prepare food", "Cooking at fire", beside(camp.fire), cookMeat))
        return true;
    if (stock.wool >= 2) return start("Make rope", "Twisting wool", beside(storage), twistRope);
    return false;
}
