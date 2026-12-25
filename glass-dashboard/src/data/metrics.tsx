import type { ReactNode } from 'react';
import { ConversionRing, ProfitArrow, SalesBars, TrafficLine } from '../components/charts';
import type { Flare } from '../components/EdgeFlare';
import type { Accent } from '../components/GlassCard';
import type { IconName } from '../components/Icon';
import type { CardPose } from '../lib/pointerLight';

export interface Metric {
    label: string;
    value: string;
    caption: string;
    accent: Accent;
    pose: CardPose;
    flares: Flare[];
    badge: IconName;
    visual: ReactNode;
    actions: { icon: IconName; label: string }[];
}

// The poses were solved from the reference image: one camera looking along a leaning stack,
// so the yaw is nearly constant and the pitch flattens out towards the bottom card.
export const metrics: Metric[] = [
    {
        label: 'Total traffic',
        value: '148,520',
        caption: 'Visits (Last 30 Days)',
        accent: 'silver',
        pose: { rotateX: 18.7, rotateY: 39.8, rotateZ: -4.7, slope: 9.3, shift: 1.1 },
        flares: [{ edge: 'bottom', at: 52, length: 22, strength: 1 }],
        badge: 'bars',
        visual: <TrafficLine />,
        actions: [
            { icon: 'clock', label: 'Traffic history' },
            { icon: 'trend', label: 'Traffic trend' },
        ],
    },
    {
        label: 'Conversion rate',
        value: '4.8%',
        caption: 'Visitor to Customer',
        accent: 'teal',
        pose: { rotateX: 12.8, rotateY: 38.4, rotateZ: -4, slope: 5, shift: 1.8 },
        flares: [
            { edge: 'left', at: 52, length: 9, strength: 1, lens: 22 },
            { edge: 'bottom', at: 53, length: 20, strength: 1 },
        ],
        badge: 'cycle',
        visual: <ConversionRing />,
        actions: [{ icon: 'trend', label: 'Conversion trend' }],
    },
    {
        label: 'Total sales',
        value: '$89,450',
        caption: 'Revenue (Last 30 Days)',
        accent: 'orange',
        pose: { rotateX: 7, rotateY: 37, rotateZ: -4, slope: 0.3, shift: 1.5 },
        flares: [
            { edge: 'left', at: 50, length: 11, strength: 1, lens: 20 },
            { edge: 'top', at: 52, length: 14, strength: 0.8 },
            { edge: 'bottom', at: 54, length: 14, strength: 0.85 },
            { edge: 'bottom', at: 88, length: 12, strength: 0.95, lens: 30 },
        ],
        badge: 'bars',
        visual: <SalesBars />,
        actions: [
            { icon: 'histogram', label: 'Sales breakdown' },
            { icon: 'gear', label: 'Sales settings' },
        ],
    },
    {
        label: 'Gross profit',
        value: '$36,780',
        caption: 'Net Earnings',
        accent: 'gold',
        pose: { rotateX: 0, rotateY: 36.7, rotateZ: -4.3, slope: -5.3, shift: 2.5 },
        flares: [
            { edge: 'top', at: 52, length: 17, strength: 1 },
            { edge: 'left', at: 36, length: 8, strength: 0.4, lens: 14 },
            { edge: 'bottom', at: 7, length: 11, strength: 1, lens: 18 },
        ],
        badge: 'trend',
        visual: <ProfitArrow />,
        actions: [
            { icon: 'trend', label: 'Profit trend' },
            { icon: 'gear', label: 'Profit settings' },
        ],
    },
];
