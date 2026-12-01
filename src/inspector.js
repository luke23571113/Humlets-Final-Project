export function createInspector() {
    const popup = document.querySelector("#creature-info");
    const stats = popup.querySelector(".stats");
    let timer;

    function hide() {
        clearInterval(timer);
        popup.hidden = true;
    }

    function show(creature, x, y) {
        hide();
        const { title, rows } = creature.info();
        popup.querySelector(".creature-name").textContent = title;
        stats.replaceChildren();
        const fields = {};
        for (const label of Object.keys(rows)) {
            const term = document.createElement("dt");
            term.textContent = label;
            fields[label] = document.createElement("dd");
            stats.append(term, fields[label]);
        }
        function refresh() {
            if (creature.body && !creature.body.removed) return show(creature.body, x, y);
            if (creature.removed) return hide();
            for (const [label, value] of Object.entries(creature.info().rows))
                fields[label].textContent = value;
        }
        refresh();
        popup.hidden = false;
        const { width, height } = popup.getBoundingClientRect();
        // Flip the popup when it would run past a window edge.
        let left = x + 12;
        let top = y + 12;
        if (left + width > innerWidth) left = x - width - 12;
        if (top + height > innerHeight) top = y - height - 12;
        popup.style.left = Math.max(0, left) + "px";
        popup.style.top = Math.max(0, top) + "px";
        timer = setInterval(refresh, 250);
    }

    window.addEventListener("keydown", (event) => {
        if (event.key === "Escape") hide();
    });
    window.addEventListener("resize", hide);
    document.querySelector("#tools").addEventListener("click", hide);
    return { show, hide };
}
