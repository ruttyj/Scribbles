interface Point {
    x: number;
    y: number;
}

function toPolyline(points: Point[]): string {
    return points.map((point) => `${point.x},${point.y}`).join(' ');
}

// --- Total traffic --------------------------------------------

const trafficPoints: Point[] = [
    { x: 4, y: 44 },
    { x: 21, y: 27 },
    { x: 40, y: 36 },
    { x: 56, y: 8 },
    { x: 80, y: 27 },
    { x: 95, y: 5 },
    { x: 109, y: 9 },
    { x: 120, y: 4 },
];

export function TrafficLine() {
    return (
        <svg className="chart chart--traffic" viewBox="0 0 124 62" role="img" aria-label="Traffic trending up over 30 days">
            <defs>
                <linearGradient id="traffic-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#6ee7a0" stopOpacity="0.55" />
                    <stop offset="1" stopColor="#6ee7a0" stopOpacity="0" />
                </linearGradient>
            </defs>
            <polygon points={`80,27 95,5 109,9 120,4 120,60 80,60`} fill="url(#traffic-fill)" />
            <polyline points={toPolyline(trafficPoints)} />
            {trafficPoints.map((point) => (
                <circle key={point.x} cx={point.x} cy={point.y} r="2.7" />
            ))}
        </svg>
    );
}

// --- Conversion rate ------------------------------------------

/** Share of the ring that is lit. Decorative progress towards target, not the 4.8% itself. */
const RING_PROGRESS = 84;

const conversionPoints: Point[] = [
    { x: 2, y: 23 },
    { x: 17, y: 22 },
    { x: 26, y: 9 },
    { x: 46, y: 20 },
    { x: 56, y: 4 },
    { x: 68, y: 10 },
    { x: 82, y: 4 },
];

export function ConversionRing() {
    return (
        <>
            <svg className="chart chart--ring" viewBox="0 0 100 100" role="img" aria-label="84% of conversion target reached">
                <defs>
                    <linearGradient id="ring-stroke" x1="0.7" y1="0" x2="0.3" y2="1">
                        <stop offset="0" stopColor="#a5f5e6" />
                        <stop offset="1" stopColor="#4cc3c4" />
                    </linearGradient>
                </defs>
                <circle className="chart__track" cx="50" cy="50" r="42" />
                <circle
                    className="chart__progress"
                    cx="50"
                    cy="50"
                    r="42"
                    pathLength="100"
                    strokeDasharray={`${RING_PROGRESS} 100`}
                    transform="rotate(-90 50 50)"
                />
            </svg>
            <svg className="chart chart--spark" viewBox="0 0 84 30" aria-hidden="true">
                <defs>
                    <linearGradient id="spark-fill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0" stopColor="#dffcf7" stopOpacity="0.32" />
                        <stop offset="1" stopColor="#dffcf7" stopOpacity="0" />
                    </linearGradient>
                </defs>
                <polygon points={`${toPolyline(conversionPoints)} 82,30 2,30`} fill="url(#spark-fill)" />
                <polyline points={toPolyline(conversionPoints)} />
            </svg>
        </>
    );
}

// --- Total sales ----------------------------------------------

const salesBars = [38, 62, 90, 66, 100];

export function SalesBars() {
    return (
        <svg className="chart chart--bars" viewBox="0 0 110 100" role="img" aria-label="Revenue rising across five periods">
            <defs>
                <linearGradient id="bar-fill" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="100">
                    <stop offset="0" stopColor="#ffb469" />
                    <stop offset="1" stopColor="#f0693a" />
                </linearGradient>
            </defs>
            {salesBars.map((height, index) => (
                <rect key={index} x={index * 22.5} y={100 - height} width="18" height={height} rx="1" fill="url(#bar-fill)" />
            ))}
        </svg>
    );
}

// --- Gross profit ---------------------------------------------

export function ProfitArrow() {
    return (
        <svg className="chart chart--arrow" viewBox="0 0 120 100" role="img" aria-label="Profit climbing">
            <defs>
                <linearGradient id="arrow-fill" x1="0" y1="1" x2="1" y2="0">
                    <stop offset="0" stopColor="#a47c3c" />
                    <stop offset="0.45" stopColor="#e5c078" />
                    <stop offset="1" stopColor="#fff0c4" />
                </linearGradient>
            </defs>
            <path d="M2 93 L35 45 L59 70 L93 25 L82 18 L116 4 L112 41 L102 32 L61 85 L36 59 L10 98Z" fill="url(#arrow-fill)" />
            <path className="chart__bevel" d="M2 93 L35 45 L59 70 L93 25" />
        </svg>
    );
}
