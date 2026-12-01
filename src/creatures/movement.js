import { TILE_SIZE } from "../terrain-layout.js";

// A walking creature reserves both ends of its step.
export function occupiesTile(state, col, row) {
    if (state.col === col && state.row === row) return true;
    if (!state.next) return false;
    return state.next.col === col && state.next.row === row;
}

// Draw the feet between the current tile and the destination.
export function feetPosition(state) {
    const next = state.next ?? state;
    const stepX = (next.col - state.col) * state.progress;
    const stepY = (next.row - state.row) * state.progress;
    return {
        x: (state.col + 0.5 + stepX) * TILE_SIZE,
        y: (state.row + 1 + stepY) * TILE_SIZE,
    };
}

export function faceTile(state, next) {
    if (next.col < state.col) return "left";
    if (next.col > state.col) return "right";
    if (next.row < state.row) return "up";
    return "down";
}

export function finishStep(state) {
    state.col = state.next.col;
    state.row = state.next.row;
    state.next = null;
    state.progress = 0;
}
