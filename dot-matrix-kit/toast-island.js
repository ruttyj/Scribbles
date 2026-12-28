'use strict';

// Live toast island: the rail below starts a job. The island widens, counts the job up on a row of dots and then
// says how it went, each outcome in a light of its own.

const TOAST_LOOK = { pitch: 2.52, size: 1.9, burst: 5.6, spin: 1.1, turn: 7.5 };
const BUSY_WIDTH = 408;
const RAIL_STEP = 71;
const PROGRESS_DOTS = 38;
const DONE_AT = 0.7; // how far a run has come when its result appears

// The dots that count are smaller and paler than those of the icon.
const BUSY_COUNT = { core: [228, 240, 255], halo: [175, 212, 235] };
const DUSK_COUNT = { core: [255, 228, 222], halo: [175, 148, 150] };
const OUTCOMES = {
    good: { day: 0, light: LIGHT.green, count: inkOf({ core: [150, 232, 208], halo: [75, 165, 140] }, 0) },
    paid: { day: 1, light: LIGHT.blue, count: { ...inkOf({ core: [212, 168, 124], halo: [0, 0, 0] }, 0), halo: 0 } },
    alarm: { day: 0, light: LIGHT.red, count: inkOf({ core: [235, 140, 152], halo: [175, 75, 90] }, 0) }
};

// `width` is that of the well once the result is there. The rail's buttons have the same order.
const JOBS = [
    {
        icon: 'share', endIcon: 'check', outcome: 'good', width: 392,
        busy: ['Uploading assets', '24 files · 18 MB'], done: ['Upload complete', '24 files · 18 MB']
    },
    {
        icon: 'rocket', endIcon: 'check', outcome: 'good', width: 392,
        busy: ['Building zerowing.in', 'main → edge'], done: ['Live on zerowing.in', 'Built in 1.4s']
    },
    {
        icon: 'card', endIcon: 'check', outcome: 'paid', width: 384,
        busy: ['Authorizing card', 'Verifying · $49.00'], done: ['Payment verified', 'Pro license · $49.00']
    },
    {
        icon: 'alert', endIcon: 'alert', outcome: 'alarm', width: 396,
        busy: ['Checking edge nodes', 'us-east-1 latency spike'], done: ['API rate limit 92%', 'us-east-1 · 18s reset']
    }
];

const toastStage = document.querySelector('#toast-island');
const toastShell = toastStage.querySelector('.island');
const toastWell = toastShell.querySelector('.well');
const toastMedallion = toastShell.querySelector('.lens');
const toastTitle = toastStage.querySelector('strong');
const toastDetail = toastStage.querySelector('small');
const toastPercent = toastStage.querySelector('.percent');
const railLens = toastStage.querySelector('.rail .lens');
const railButtons = toastStage.querySelectorAll('button');
const [toastIcon, progressRow] = Array.from(toastStage.querySelectorAll('canvas'), openCanvas);

const toast = { job: JOBS[1], isMoving: false };
const railSpring = { value: 1, velocity: 0, stiffness: 360, damping: 33, draw: placeRailLens };

function placeRailLens() {
    railLens.style.translate = `${(railSpring.value * RAIL_STEP).toFixed(2)}px`;
}

// --- Drawing -------------------------------------------------------------

/** The first `lit` dots shine, and while the job runs the last of them is the brightest. */
function drawCount(lit, ink) {
    clearCanvas(progressRow);
    const dots = [];
    for (let index = 0; index < PROGRESS_DOTS; index += 1) {
        dots.push({ x: 8 + index * 7.4, y: 8, opacity: index < lit ? 1 : 0.025 });
    }
    drawDots(progressRow, dots, 2.1, ink);

    if (lit > 0 && lit < PROGRESS_DOTS) {
        drawDots(progressRow, [dots[lit - 1]], 2.9, { ...ink, halo: 0.45 });
    }
}

function showToastTexts([title, detail], percent) {
    setText(toastTitle, title);
    setText(toastDetail, detail);
    setText(toastPercent, percent);
}

function drawToast(from, job, progress) {
    const isDone = progress >= DONE_AT;
    const outcome = OUTCOMES[job.outcome];
    const isPastDusk = progress > 0.5;
    const mood = moodBetween(OUTCOMES[from.outcome].day, outcome.day, progress);
    if (isPastDusk && job.outcome === 'alarm') {
        mood.dusk **= 1.4; // red breaks through sooner than the other lights
    }
    showMood(toastStage, mood);
    toastShell.style.scale = 1 + 0.015 * mood.dusk;

    const wide = lerp(from.width, BUSY_WIDTH, inOutCubic(seg(progress, 0, 0.288)));
    toastWell.style.width = `${lerp(wide, job.width, inOutCubic(seg(progress, 0.694, 1)))}px`;

    // The colours of the outcome change behind the deepest dusk, where nobody can see it.
    toastStage.dataset.outcome = isPastDusk ? job.outcome : from.outcome;
    toastMedallion.dataset.outcome = isPastDusk ? job.outcome : 'busy';

    clearCanvas(toastIcon);
    const morph = { from: job.icon, via: 'vortex', to: job.endIcon };
    drawMorph(toastIcon, 26, 26, morph, progress, TOAST_LOOK, dotInk(mood, isPastDusk ? outcome.light : LIGHT.blue));

    // The dots count a little slower than the figure, so they are still on their way when the result appears.
    const lit = Math.min(PROGRESS_DOTS, Math.ceil(seg(progress, 0.05, 0.76) * PROGRESS_DOTS));
    if (isDone) {
        showToastTexts(job.done, '');
        drawCount(lit, outcome.count);
    } else {
        showToastTexts(job.busy, `${Math.floor(seg(progress, 0.06, DONE_AT) * 100)}%`);
        drawCount(lit, inkOf(mixLights(BUSY_COUNT, DUSK_COUNT, mood.dusk), 0));
    }
}

// --- Behaviour -----------------------------------------------------------

function markActiveJob(active) {
    for (const button of railButtons) {
        button.ariaCurrent = button === active ? 'true' : null;
    }
}

async function startJob(index) {
    if (toast.isMoving) {
        return;
    }

    const from = toast.job;
    toast.isMoving = true;
    toast.job = JOBS[index];
    markActiveJob(railButtons[index]);
    springTo(railSpring, index);
    await run(1.75, (progress) => drawToast(from, toast.job, progress));
    toast.isMoving = false;
}

railButtons.forEach((button, index) => {
    button.addEventListener('click', () => startJob(index));
});

markActiveJob(railButtons[1]);
placeRailLens();
drawToast(toast.job, toast.job, 1);
