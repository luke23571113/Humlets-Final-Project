export function showPopulation(camp) {
    const menu = document.querySelector("#population");
    const total = menu.querySelector("[data-total]");
    const beds = menu.querySelector("[data-beds]");
    const roles = menu.querySelectorAll("[data-role]");

    function refresh() {
        const population = String(camp.humans.length);
        if (total.textContent !== population) total.textContent = population;
        if (!menu.open) return;

        const counts = { Hunter: 0, Forager: 0, Worker: 0, Young: 0 };
        let occupied = 0;
        for (const human of camp.humans) {
            let group = human.state.role;
            if (human.state.maturity > 0) group = "Young";
            counts[group]++;
            if (human.home) occupied++;
        }
        for (const field of roles) field.textContent = counts[field.dataset.role];
        beds.textContent = occupied + " / " + camp.capacity();
    }

    menu.addEventListener("toggle", refresh);
    document.addEventListener("pointerdown", (event) => {
        if (menu.open && !menu.contains(event.target)) menu.open = false;
    });
    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && menu.open) {
            menu.open = false;
            menu.querySelector("summary").focus();
        }
    });
    refresh();
    setInterval(refresh, 500);
}
