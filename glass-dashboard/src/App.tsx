import { Headline } from './components/Headline';
import { MetricCard } from './components/MetricCard';
import { Scene } from './components/Scene';
import { metrics } from './data/metrics';

export function App() {
    return (
        <>
            <Scene />
            <main className="stage">
                <section className="stack" aria-label="Key metrics">
                    {metrics.map((metric) => (
                        <MetricCard key={metric.label} metric={metric} />
                    ))}
                </section>
                <Headline />
            </main>
        </>
    );
}
