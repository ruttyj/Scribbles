import { useRef, type CSSProperties, type ReactNode } from 'react';
import { usePointerLight } from '../hooks/usePointerLight';
import type { CardPose } from '../lib/pointerLight';
import { EdgeFlare, type Flare } from './EdgeFlare';

export type Accent = 'silver' | 'teal' | 'orange' | 'gold';

interface GlassCardProps {
    accent: Accent;
    pose: CardPose;
    flares: Flare[];
    children: ReactNode;
}

/**
 * A slab of lit glass. The layers are flat siblings that each apply the same 3D pose at a
 * different depth, rather than children of a `preserve-3d` parent: that keeps
 * `backdrop-filter` sampling the scene reliably. DOM order is back to front.
 */
export function GlassCard({ accent, pose, flares, children }: GlassCardProps) {
    const cardRef = useRef<HTMLElement>(null);
    usePointerLight(cardRef, pose);

    const poseVariables = {
        '--rx': `${pose.rotateX}deg`,
        '--ry': `${pose.rotateY}deg`,
        '--rz': `${pose.rotateZ}deg`,
        '--level': `${pose.slope}deg`,
        '--shift': `${pose.shift}rem`,
    } as CSSProperties;

    return (
        <article ref={cardRef} className="glass" data-accent={accent} style={poseVariables}>
            <span className="glass__layer glass__spill" />
            <span className="glass__layer glass__pane" />
            <span className="glass__layer glass__side glass__side--back" />
            <span className="glass__layer glass__side" />

            <div className="glass__layer glass__face">
                <span className="glass__sheen" />
                <span className="glass__pointer" />
                <CornerArc corner="top" />
                <CornerArc corner="bottom" />
                {children}
                <span className="glass__rim" />
                <span className="glass__rim glass__rim--pointer" />
            </div>

            <span className="glass__layer glass__flares" aria-hidden="true">
                {flares.map((flare) => (
                    <EdgeFlare key={`${flare.edge}-${flare.at}`} flare={flare} />
                ))}
            </span>
        </article>
    );
}

/** The small crescent of caught light tucked inside a left-hand corner. */
function CornerArc({ corner }: { corner: 'top' | 'bottom' }) {
    return (
        <svg className={`glass__arc glass__arc--${corner}`} viewBox="0 0 16 16" aria-hidden="true">
            <path d="M1.5 14.5 Q1.8 2.2 14.5 1.5 Q15.4 3.6 13.6 4.6 Q6.6 6 5 13.6 Q3.6 15.6 1.5 14.5Z" />
        </svg>
    );
}
