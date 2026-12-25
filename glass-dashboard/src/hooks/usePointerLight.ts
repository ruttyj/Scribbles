import { useEffect, type RefObject } from 'react';
import { computePointerLight, type CardPose, type PointerLight } from '../lib/pointerLight';
import { usePrefersReducedMotion } from './usePrefersReducedMotion';

const lightVariables = ['--light-x', '--light-y', '--tilt-x', '--tilt-y', '--lit'];

function applyLight(card: HTMLElement, light: PointerLight): void {
    card.style.setProperty('--light-x', `${light.x.toFixed(2)}%`);
    card.style.setProperty('--light-y', `${light.y.toFixed(2)}%`);
    card.style.setProperty('--tilt-x', `${light.tiltX.toFixed(2)}deg`);
    card.style.setProperty('--tilt-y', `${light.tiltY.toFixed(2)}deg`);
    card.style.setProperty('--lit', light.lit.toFixed(3));
}

/** Drops the inline values so the card eases back to the resting light in the stylesheet. */
function clearLight(card: HTMLElement): void {
    for (const variable of lightVariables) {
        card.style.removeProperty(variable);
    }
}

/**
 * Lights and tilts a card from the pointer, wherever it is on the page, by writing CSS custom
 * properties. Does nothing when the user prefers reduced motion.
 */
export function usePointerLight(cardRef: RefObject<HTMLElement | null>, pose: CardPose): void {
    const prefersReducedMotion = usePrefersReducedMotion();

    useEffect(() => {
        const card = cardRef.current;
        if (!card || prefersReducedMotion) {
            return;
        }

        let frame = 0;

        const handleMove = (event: PointerEvent) => {
            const { clientX, clientY } = event;
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => {
                applyLight(card, computePointerLight(clientX, clientY, card.getBoundingClientRect(), pose));
            });
        };

        // Also fires when a finger lifts, so touch does not leave a card stuck mid-tilt.
        const handleLeave = () => {
            cancelAnimationFrame(frame);
            clearLight(card);
        };

        const page = document.documentElement;
        window.addEventListener('pointermove', handleMove, { passive: true });
        page.addEventListener('pointerleave', handleLeave);

        return () => {
            window.removeEventListener('pointermove', handleMove);
            page.removeEventListener('pointerleave', handleLeave);
            handleLeave();
        };
    }, [cardRef, pose, prefersReducedMotion]);
}
