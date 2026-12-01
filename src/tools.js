import { MATERIALS } from "./terrain-layout.js";

export function createToolPicker() {
    const root = document.querySelector("#tools");
    const buttons = root.querySelectorAll("[data-tool]");
    const state = { tool: null, material: "grass", size: 1, animal: "sheep" };
    root.querySelector("#human-option").hidden = !import.meta.env.DEV;
    const status = document.querySelector("#animal-status");

    for (const [index, material] of MATERIALS.entries()) {
        const label = document.createElement("label");
        const name = material[0].toUpperCase() + material.slice(1);
        label.innerHTML = `<input type="radio" name="material" value="${material}"><span><i></i>${name}</span>`;
        label.querySelector("i").style.backgroundPositionX = `-${index * 64}px`;
        label.querySelector("input").checked = material === state.material;
        root.querySelector(".materials").append(label);
    }

    function activate(tool) {
        state.tool = tool;
        status.textContent = "";
        for (const button of buttons) {
            const active = button.dataset.tool === tool;
            button.setAttribute("aria-expanded", String(active));
            document.getElementById(button.getAttribute("aria-controls")).hidden = !active;
        }
    }
    for (const button of buttons) {
        button.onclick = () => {
            const tool = button.dataset.tool;
            if (state.tool === tool) activate(null);
            else activate(tool);
        };
    }
    root.onchange = ({ target }) => {
        if (target.name === "animal") state.animal = target.value;
        if (target.name === "material") state.material = target.value;
        if (target.name === "size") state.size = Number(target.value);
    };
    window.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && state.tool) {
            root.querySelector('[aria-expanded="true"]').focus();
            activate(null);
        }
    });
    return {
        state,
        report: (message) => {
            status.textContent = message;
        },
    };
}
