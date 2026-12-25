// Horizontal positions are rem from the centre line, so the scene keeps its relationship to the
// cards at every window width; vertical positions are percent of the viewport height.

export interface Orb {
    x: number;
    y: number;
    /** Diameter in rem. */
    size: number;
    tone: 'cream' | 'amber' | 'cool' | 'teal';
    opacity: number;
    /** Seconds for one leg of the drift. */
    drift: number;
}

export const orbs: Orb[] = [
    // Around the column, as in the reference.
    { x: 23.6, y: 16.6, size: 6.4, tone: 'cream', opacity: 0.6, drift: 19 },
    { x: 31, y: 15.4, size: 4.2, tone: 'cream', opacity: 0.3, drift: 24 },
    { x: 29, y: 8, size: 7.5, tone: 'cool', opacity: 0.2, drift: 27 },
    { x: -30.6, y: 24.8, size: 3.4, tone: 'cream', opacity: 0.85, drift: 21 },
    { x: -28, y: 64, size: 3.4, tone: 'amber', opacity: 0.85, drift: 18 },
    { x: 34.6, y: 80, size: 13, tone: 'amber', opacity: 0.32, drift: 30 },
    { x: 31, y: 41.6, size: 6.4, tone: 'cream', opacity: 0.55, drift: 25 },
    { x: -32.6, y: 82, size: 2.2, tone: 'cream', opacity: 0.3, drift: 22 },
    { x: 33.8, y: 68.6, size: 2.6, tone: 'amber', opacity: 0.3, drift: 20 },

    // Behind the cards, so the glass has light to blur.
    { x: 12, y: 13, size: 17, tone: 'cool', opacity: 0.6, drift: 26 },
    { x: -16, y: 22, size: 7, tone: 'cream', opacity: 0.42, drift: 23 },
    { x: 17, y: 31, size: 11, tone: 'teal', opacity: 0.55, drift: 28 },
    { x: -17, y: 40, size: 8, tone: 'teal', opacity: 0.45, drift: 21 },
    { x: 18, y: 47, size: 9, tone: 'amber', opacity: 0.46, drift: 24 },
    { x: -4, y: 58, size: 8, tone: 'amber', opacity: 0.4, drift: 27 },
    { x: 19, y: 73, size: 9, tone: 'cream', opacity: 0.36, drift: 22 },

    // Out in the wings, only seen on wide windows.
    { x: -56, y: 18, size: 9, tone: 'cream', opacity: 0.32, drift: 26 },
    { x: -72, y: 58, size: 14, tone: 'amber', opacity: 0.22, drift: 31 },
    { x: -48, y: 80, size: 5, tone: 'cream', opacity: 0.4, drift: 20 },
    { x: -88, y: 32, size: 5, tone: 'cool', opacity: 0.3, drift: 24 },
    { x: 54, y: 27, size: 5, tone: 'cream', opacity: 0.5, drift: 22 },
    { x: 68, y: 62, size: 10, tone: 'cream', opacity: 0.24, drift: 29 },
    { x: 86, y: 38, size: 15, tone: 'cool', opacity: 0.16, drift: 33 },
    { x: 52, y: 88, size: 6, tone: 'amber', opacity: 0.34, drift: 23 },
];

export interface Mote {
    x: number;
    y: number;
}

/** Tiny sharp sparks that sit nearer the focal plane. */
export const motes: Mote[] = [
    { x: 12.4, y: 10.2 },
    { x: 20, y: 28.8 },
    { x: 20.6, y: 61 },
    { x: 27.6, y: 9.6 },
    { x: -23, y: 59.8 },
    { x: -24, y: 84.4 },
    { x: -46, y: 40 },
    { x: 47, y: 52 },
    { x: 63, y: 16 },
];

export interface GhostPanel {
    x: number;
    y: number;
    width: number;
    height: number;
    kind: 'gauge' | 'list';
}

/** `x` is the panel's centre and `y` its top edge. */
export const ghostPanels: GhostPanel[] = [
    { x: -36, y: 31, width: 19, height: 37, kind: 'gauge' },
    { x: -36, y: 5, width: 20, height: 18, kind: 'gauge' },
    { x: 34, y: 22, width: 19, height: 31, kind: 'list' },
    { x: 34, y: 60, width: 14, height: 9, kind: 'list' },
    { x: -66, y: 38, width: 24, height: 34, kind: 'list' },
    { x: 66, y: 34, width: 26, height: 36, kind: 'gauge' },
];
