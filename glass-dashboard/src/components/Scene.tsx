import type { CSSProperties } from 'react';
import { ghostPanels, motes, orbs, type GhostPanel, type Orb } from '../data/scene';

/** The out-of-focus room behind the cards. Purely decorative. */
export function Scene() {
    return (
        <div className="scene" aria-hidden="true">
            <div className="scene__beam" />
            <div className="scene__line scene__line--upper" />
            <div className="scene__line scene__line--lower" />
            <div className="scene__line scene__line--corner" />
            <div className="scene__dots" />

            {ghostPanels.map((panel) => (
                <Ghost key={`${panel.x}:${panel.y}`} panel={panel} />
            ))}
            {orbs.map((orb) => (
                <BokehOrb key={`${orb.x}:${orb.y}`} orb={orb} />
            ))}
            {motes.map((mote) => (
                <span
                    key={`${mote.x}:${mote.y}`}
                    className="mote"
                    style={{ '--x': `${mote.x}rem`, '--y': `${mote.y}%` } as CSSProperties}
                />
            ))}

            <div className="scene__vignette" />
        </div>
    );
}

function BokehOrb({ orb }: { orb: Orb }) {
    const variables = {
        '--x': `${orb.x}rem`,
        '--y': `${orb.y}%`,
        '--size': `${orb.size}rem`,
        '--drift': `${orb.drift}s`,
        opacity: orb.opacity,
    } as CSSProperties;

    return <span className={`orb orb--${orb.tone}`} style={variables} />;
}

function Ghost({ panel }: { panel: GhostPanel }) {
    const variables = {
        '--x': `${panel.x}rem`,
        '--y': `${panel.y}%`,
        width: `${panel.width}rem`,
        height: `${panel.height}rem`,
    } as CSSProperties;

    return (
        <div className="ghost" style={variables}>
            {panel.kind === 'gauge' && <span className="ghost__gauge" />}
            <span className="ghost__row" />
            <span className="ghost__row" />
            <span className="ghost__row" />
        </div>
    );
}
