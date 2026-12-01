const STEP = 1 / 30;

export function createSimulation() {
    let remainder = 0;
    const clock = { speed: 0, time: 0, advance };
    function advance(realSeconds, update) {
        if (!clock.speed) return;
        // Small steps keep movement and job decisions consistent at every speed.
        remainder += Math.min(realSeconds, 0.25) * clock.speed;
        while (remainder >= STEP) {
            remainder -= STEP;
            clock.time += STEP;
            update(STEP);
        }
    }
    return clock;
}
