import type { CSSProperties } from 'react';

export interface Flare {
    edge: 'top' | 'bottom' | 'left';
    /** Position along the edge, in percent from its left or top end. */
    at: number;
    /** Length of the hot streak along the edge, in rem. */
    length: number;
    /** 0 to 1. */
    strength: number;
    /** Length in rem of the level, camera-style lens streak through the hot spot. */
    lens?: number;
}

/** A hot spot where the rim catches the light, with bloom and an optional lens streak. */
export function EdgeFlare({ flare }: { flare: Flare }) {
    const variables = {
        '--at': `${flare.at}%`,
        '--length': `${flare.length}rem`,
        '--strength': flare.strength,
        '--lens': `${flare.lens ?? 0}rem`,
    } as CSSProperties;

    return (
        <span className={`flare flare--${flare.edge}`} style={variables}>
            <span className="flare__bloom" />
            <span className="flare__streak" />
            {flare.lens !== undefined && <span className="flare__lens" />}
        </span>
    );
}
