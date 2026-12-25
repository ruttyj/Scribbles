import type { Metric } from '../data/metrics';
import { GlassCard } from './GlassCard';
import { Icon } from './Icon';

export function MetricCard({ metric }: { metric: Metric }) {
    return (
        <GlassCard accent={metric.accent} pose={metric.pose} flares={metric.flares}>
            <div className="metric">
                <h2 className="metric__label">{metric.label}</h2>
                <p className="metric__value">{metric.value}</p>
                <p className="metric__caption">{metric.caption}</p>
            </div>

            <span className="metric__badge">
                <Icon name={metric.badge} />
            </span>

            {metric.visual}

            <div className="metric__actions">
                {metric.actions.map((action) => (
                    <button key={action.label} type="button" aria-label={action.label} title={action.label}>
                        <Icon name={action.icon} />
                    </button>
                ))}
            </div>
        </GlassCard>
    );
}
