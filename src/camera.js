const PAN_SPEED = 300; // World pixels per second.
const WHEEL_ZOOM_SPEED = 0.002;
const MAX_ZOOM = 4;

export function addCameraControls(k, worldWidth, worldHeight) {
    function moveCamera(position, zoom = k.getCamScale().x) {
        // setCamPos() uses the center, so leave half a view on each side.
        const halfWidth = k.width() / (2 * zoom);
        const halfHeight = k.height() / (2 * zoom);
        k.setCamPos(
            k.clamp(position.x, halfWidth, worldWidth - halfWidth),
            k.clamp(position.y, halfHeight, worldHeight - halfHeight),
        );
    }

    function setBoundedZoom(requestedZoom = k.getCamScale().x) {
        const width = k.width();
        const height = k.height();
        if (width === 0 || height === 0) return;

        // Use the larger ratio so the world covers both canvas dimensions.
        const minZoom = Math.max(width / worldWidth, height / worldHeight);
        const zoom = k.clamp(requestedZoom, minZoom, Math.max(MAX_ZOOM, minZoom));
        k.setCamScale(zoom);
        moveCamera(k.getCamPos(), zoom);
    }

    setBoundedZoom();
    k.onResize(() => setBoundedZoom());

    k.onUpdate(() => {
        const x = Number(k.isKeyDown("d")) - Number(k.isKeyDown("a"));
        const y = Number(k.isKeyDown("s")) - Number(k.isKeyDown("w"));
        if (x === 0 && y === 0) return;

        // Normalize diagonal movement and scale by elapsed time.
        const movement = k
            .vec2(x, y)
            .unit()
            .scale(PAN_SPEED * k.dt());
        moveCamera(k.getCamPos().add(movement));
    });

    k.onScroll((delta) => {
        const zoom = k.getCamScale().x - delta.y * WHEEL_ZOOM_SPEED;
        setBoundedZoom(zoom);
    });
}
