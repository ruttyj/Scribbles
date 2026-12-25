export interface CardPose {
    /** Resting rotation in degrees. */
    rotateX: number;
    rotateY: number;
    rotateZ: number;
    /** Slope of the card's horizontal axis as seen on screen, in degrees. Keeps lens streaks level. */
    slope: number;
    /** Horizontal nudge in rem that keeps the foreshortened card visually centred. */
    shift: number;
}

export interface Box {
    left: number;
    top: number;
    width: number;
    height: number;
}

export interface PointerLight {
    /** Pointer position on the face, in percent. May fall outside 0 to 100. */
    x: number;
    y: number;
    /** Extra rotation in degrees that turns the face towards the pointer. */
    tiltX: number;
    tiltY: number;
    /** How strongly the pointer lights the card: 1 over it, fading to 0 with distance. */
    lit: number;
}

const MAX_TILT = 6;

/** Distance from the card's edge, in card heights, at which the light has faded out. */
const REACH = 1.2;

/** Must match perspective() and the card width in glass.css. */
const PERSPECTIVE_IN_CARD_WIDTHS = 207 / 46.3;

const DEGREES_TO_RADIANS = Math.PI / 180;

function clamp(value: number, low: number, high: number): number {
    return Math.min(Math.max(value, low), high);
}

interface Rotation {
    rotateX: number;
    rotateY: number;
    rotateZ: number;
}

interface Vector {
    x: number;
    y: number;
    z: number;
}

/** Same order as the CSS transform: rotateX(...) rotateY(...) rotateZ(...). */
function rotate(point: Vector, rotation: Rotation): Vector {
    const angleX = rotation.rotateX * DEGREES_TO_RADIANS;
    const angleY = rotation.rotateY * DEGREES_TO_RADIANS;
    const angleZ = rotation.rotateZ * DEGREES_TO_RADIANS;

    const rolled = {
        x: point.x * Math.cos(angleZ) - point.y * Math.sin(angleZ),
        y: point.x * Math.sin(angleZ) + point.y * Math.cos(angleZ),
        z: point.z,
    };
    const yawed = {
        x: rolled.x * Math.cos(angleY) + rolled.z * Math.sin(angleY),
        y: rolled.y,
        z: rolled.z * Math.cos(angleY) - rolled.x * Math.sin(angleY),
    };

    return {
        x: yawed.x,
        y: yawed.y * Math.cos(angleX) - yawed.z * Math.sin(angleX),
        z: yawed.y * Math.sin(angleX) + yawed.z * Math.cos(angleX),
    };
}

/**
 * Finds the spot on a posed card that is seen at a screen offset from the card's centre, as an
 * offset from the centre in the card's own axes.
 *
 * A face point (a, b) sits at a * right + b * down in space, and perspective draws it at
 * x * distance / (distance - z). Setting that equal to the screen offset gives two linear
 * equations in a and b, solved here with Cramer's rule.
 */
function screenToFace(offsetX: number, offsetY: number, distance: number, rotation: Rotation) {
    const right = rotate({ x: 1, y: 0, z: 0 }, rotation);
    const down = rotate({ x: 0, y: 1, z: 0 }, rotation);

    const rightX = distance * right.x + offsetX * right.z;
    const downX = distance * down.x + offsetX * down.z;
    const rightY = distance * right.y + offsetY * right.z;
    const downY = distance * down.y + offsetY * down.z;
    const determinant = rightX * downY - downX * rightY;

    return {
        x: (distance * (offsetX * downY - offsetY * downX)) / determinant,
        y: (distance * (offsetY * rightX - offsetX * rightY)) / determinant,
    };
}

/**
 * Works out how a pointer at (clientX, clientY) lights a card. `box` is the card's layout box
 * before its 3D pose.
 */
export function computePointerLight(clientX: number, clientY: number, box: Box, pose: CardPose): PointerLight {
    const offsetX = clientX - (box.left + box.width / 2);
    const offsetY = clientY - (box.top + box.height / 2);
    const distance = box.width * PERSPECTIVE_IN_CARD_WIDTHS;

    const resting = screenToFace(offsetX, offsetY, distance, pose);
    const outsideX = Math.max(Math.abs(resting.x) - box.width / 2, 0);
    const outsideY = Math.max(Math.abs(resting.y) - box.height / 2, 0);
    const lit = clamp(1 - Math.hypot(outsideX, outsideY) / (box.height * REACH), 0, 1);

    const tiltX = -clamp((resting.y / box.height) * 2, -1, 1) * MAX_TILT * lit;
    const tiltY = clamp((resting.x / box.width) * 2, -1, 1) * MAX_TILT * lit;

    // Tilting moves the face under the pointer, so place the highlight on the tilted card.
    const tilted = screenToFace(offsetX, offsetY, distance, {
        rotateX: pose.rotateX + tiltX,
        rotateY: pose.rotateY + tiltY,
        rotateZ: pose.rotateZ,
    });

    return {
        x: (tilted.x / box.width + 0.5) * 100,
        y: (tilted.y / box.height + 0.5) * 100,
        tiltX,
        tiltY,
        lit,
    };
}
