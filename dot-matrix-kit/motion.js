'use strict';

// Shared motion: easing curves, the mood of a stage, timed runs and springs.

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

// --- Easing --------------------------------------------------------------

function lerp(from, to, share) {
    return from + (to - from) * share;
}

/** How far `value` has come from `low` to `high`, kept inside 0..1. */
function seg(value, low, high) {
    return Math.min(1, Math.max(0, (value - low) / (high - low)));
}

function smoothstep(share) {
    return share * share * (3 - 2 * share);
}

function inOutCubic(share) {
    if (share < 0.5) {
        return 4 * share ** 3;
    }
    return 1 - 4 * (1 - share) ** 3;
}

/** Three-act move: eases almost halfway, drifts while dusk holds, then eases home. */
function threeActs(progress, holdStart, holdEnd) {
    if (progress < holdStart) {
        return 0.47 * inOutCubic(progress / holdStart);
    }

    if (progress < holdEnd) {
        return lerp(0.47, 0.53, seg(progress, holdStart, holdEnd));
    }
    return lerp(0.53, 1, inOutCubic(seg(progress, holdEnd, 1)));
}

// --- Mood ----------------------------------------------------------------

// Every surface has a night, a day and a dusk look, stacked and cross-faded in CSS.
// day 0 is Obsidian and day 1 is Ceramic.

/** The mood on the way from one daylight to another: dusk swells up, the daylight changes behind it, dusk fades again. */
function moodBetween(dayFrom, dayTo, progress) {
    const day = lerp(dayFrom, dayTo, smoothstep(seg(progress, 0.4, 0.56)));
    const dusk = Math.sin(Math.PI * seg(progress, 0.05, 0.95)) ** (1.25 - 0.15 * day);
    return { day, dusk };
}

function showMood(stage, mood) {
    stage.style.setProperty('--day', mood.day);
    stage.style.setProperty('--dusk', mood.dusk);
}

/** Screen readers repeat a live region with every change, so change it only when there is something new to say. */
function setText(element, text) {
    if (element.textContent !== text) {
        element.textContent = text;
    }
}

for (const lens of document.querySelectorAll('.lens')) {
    for (const mood of ['night', 'day', 'dusk']) {
        const glow = document.createElement('i');
        glow.className = mood;
        lens.append(glow);
    }
}

// --- Timed runs ----------------------------------------------------------

/** Calls `draw(progress)` on every frame, 0..1 over `seconds`. The promise resolves after the last one. */
function run(seconds, draw) {
    if (reducedMotion.matches) {
        draw(1);
        return Promise.resolve();
    }

    const start = performance.now();
    return new Promise((resolve) => {
        function step(now) {
            const progress = seg(now, start, start + seconds * 1000);
            draw(progress);
            if (progress === 1) {
                resolve();
                return;
            }
            requestAnimationFrame(step);
        }

        requestAnimationFrame(step);
    });
}

function wait(seconds) {
    return new Promise((resolve) => setTimeout(resolve, seconds * 1000));
}

// --- Springs -------------------------------------------------------------

/** Pulls `spring.value` to `target` like a weight on a damped spring. `spring.draw`, if there is one, runs on every frame. */
function springTo(spring, target) {
    spring.target = target;
    if (reducedMotion.matches) {
        spring.value = target;
        spring.velocity = 0;
        spring.draw?.();
        return;
    }

    if (!spring.moving) {
        spring.moving = true;
        spring.time = performance.now();
        requestAnimationFrame((now) => stepSpring(spring, now));
    }
}

function stepSpring(spring, now) {
    // Fixed small steps keep the motion the same at every frame rate.
    for (; spring.time < now; spring.time += 2) {
        const pull = (spring.target - spring.value) * spring.stiffness - spring.velocity * spring.damping;
        spring.velocity += pull * 0.002;
        spring.value += spring.velocity * 0.002;
    }

    const isAtRest = Math.abs(spring.target - spring.value) < 0.002 && Math.abs(spring.velocity) < 0.02;
    if (isAtRest) {
        spring.value = spring.target;
        spring.velocity = 0;
        spring.moving = false;
    } else {
        requestAnimationFrame((next) => stepSpring(spring, next));
    }
    spring.draw?.();
}
