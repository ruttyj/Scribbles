import type { ReactNode } from 'react';

export type IconName = 'bars' | 'clock' | 'trend' | 'cycle' | 'histogram' | 'gear';

const shapes: Record<IconName, ReactNode> = {
    bars: (
        <g fill="currentColor" stroke="none">
            <rect x="4" y="13" width="3.6" height="7" rx="0.6" />
            <rect x="10.2" y="4" width="3.6" height="16" rx="0.6" />
            <rect x="16.4" y="9.5" width="3.6" height="10.5" rx="0.6" />
        </g>
    ),
    clock: (
        <>
            <circle cx="12" cy="12" r="8.5" />
            <path d="M12 7v5.4l3.6 1.6" />
        </>
    ),
    trend: (
        <>
            <path d="M3.5 18l5.6-6.6 4 3.8 7-8.4" />
            <path d="M14.8 6.2l5.6-.2-.2 5.6" />
        </>
    ),
    cycle: (
        <>
            <path d="M19.4 9.4A8 8 0 0 0 5.6 7.2" />
            <path d="M4 12a8 8 0 0 0 11.6 7.1" />
            <path d="M18.4 16.8a8 8 0 0 0 1.5-3.4" />
        </>
    ),
    histogram: <path d="M4 4v16h16M8.5 16.5V9M12.5 16.5V7M16.5 16.5v-6" />,
    gear: (
        <>
            <circle cx="12" cy="12" r="6.6" />
            <circle cx="12" cy="12" r="2.2" />
            <circle cx="12" cy="12" r="8.6" strokeWidth="2.6" strokeDasharray="3.2 3.554" />
        </>
    ),
};

export function Icon({ name }: { name: IconName }) {
    return (
        <svg
            className="icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap={name === 'gear' ? 'butt' : 'round'}
            strokeLinejoin="round"
            aria-hidden="true"
        >
            {shapes[name]}
        </svg>
    );
}
