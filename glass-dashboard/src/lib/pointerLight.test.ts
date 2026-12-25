import { describe, expect, it } from 'vitest';
import { computePointerLight, type CardPose, type PointerLight } from './pointerLight';

const box = { left: 100, top: 200, width: 400, height: 200 };
const flatPose: CardPose = { rotateX: 0, rotateY: 0, rotateZ: 0, slope: 0, shift: 0 };

/** Forward projection of a lit spot, written as the CSS spec's row-by-row rotation matrices. */
function project(light: PointerLight, pose: CardPose) {
    const radians = Math.PI / 180;
    const [cosX, sinX] = [Math.cos((pose.rotateX + light.tiltX) * radians), Math.sin((pose.rotateX + light.tiltX) * radians)];
    const [cosY, sinY] = [Math.cos((pose.rotateY + light.tiltY) * radians), Math.sin((pose.rotateY + light.tiltY) * radians)];
    const [cosZ, sinZ] = [Math.cos(pose.rotateZ * radians), Math.sin(pose.rotateZ * radians)];
    const faceX = (light.x / 100 - 0.5) * box.width;
    const faceY = (light.y / 100 - 0.5) * box.height;

    const x = cosY * cosZ * faceX - cosY * sinZ * faceY;
    const y = (cosX * sinZ + sinX * sinY * cosZ) * faceX + (cosX * cosZ - sinX * sinY * sinZ) * faceY;
    const z = (sinX * sinZ - cosX * sinY * cosZ) * faceX + (sinX * cosZ + cosX * sinY * sinZ) * faceY;

    const distance = (box.width * 207) / 46.3;
    const scale = distance / (distance - z);
    return { x: 300 + x * scale, y: 300 + y * scale };
}

describe('computePointerLight', () => {
    it('lights the centre fully without tilting', () => {
        const light = computePointerLight(300, 300, box, flatPose);

        expect(light).toMatchObject({ x: 50, y: 50, lit: 1 });
        expect(light.tiltX).toBeCloseTo(0);
        expect(light.tiltY).toBeCloseTo(0);
    });

    it('turns the face towards the pointer', () => {
        const bottomRight = computePointerLight(500, 400, box, flatPose);
        const topLeft = computePointerLight(100, 200, box, flatPose);

        // Positive rotateY faces right, negative rotateX faces down.
        expect(bottomRight.tiltY).toBeCloseTo(6);
        expect(bottomRight.tiltX).toBeCloseTo(-6);
        expect(topLeft.tiltY).toBeCloseTo(-6);
        expect(topLeft.tiltX).toBeCloseTo(6);
    });

    it('fades with distance and is inert far away', () => {
        const near = computePointerLight(300, 460, box, flatPose);
        const far = computePointerLight(3000, 3000, box, flatPose);

        expect(near.lit).toBeGreaterThan(0);
        expect(near.lit).toBeLessThan(1);
        expect(far.lit).toBe(0);
        expect(far.tiltX).toBeCloseTo(0);
        expect(far.tiltY).toBeCloseTo(0);
    });

    it('lands the highlight under the pointer on a posed card', () => {
        const pose = { ...flatPose, rotateX: 18.7, rotateY: 39.8, rotateZ: -4.7 };
        const light = computePointerLight(400, 330, box, pose);
        const onScreen = project(light, pose);

        expect(onScreen.x).toBeCloseTo(400);
        expect(onScreen.y).toBeCloseTo(330);
    });
});
