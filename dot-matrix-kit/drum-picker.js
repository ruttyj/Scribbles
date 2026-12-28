'use strict';

// Drum picker: three drums of digits turn behind one lens. A swipe rolls all three; the arrow keys, or a click above or
// below the lens, roll one. Passing 12 changes AM and PM, and with them night and day.

const DRUM_PITCH = 3.65;
const DRUM_SPRING = { value: 0, velocity: 0, target: 0, stiffness: 180, damping: 23 };
const DAY_CHANGE = 1420; // milliseconds
const SPARK_INK = { core: [255, 255, 255], haloColour: [0, 0, 0], halo: 0, swell: 1 };

const drumStage = document.querySelector('#drum-picker');
const drumShell = drumStage.querySelector('.shell');
const drumWell = drumStage.querySelector('.well');
const drumSlots = drumStage.querySelectorAll('[role=spinbutton]');
const drumFace = openCanvas(drumStage.querySelector('canvas'));

const hourDrum = { ...DRUM_SPRING, x: 63.9, isEndless: true, labels: countLabels(12, 1) };
hourDrum.labels[0] = '12';
const minuteDrum = { ...DRUM_SPRING, x: 174, isEndless: true, labels: countLabels(12, 5) };
const halfDrum = { ...DRUM_SPRING, x: 274.1, isEndless: false, labels: ['PM', 'AM'] };
const drums = [hourDrum, minuteDrum, halfDrum];

const sky = { day: 0, from: 0, to: 0, start: -DAY_CHANGE, glow: 0, time: 0 };
const swipe = { from: 0, isDone: true };

function countLabels(count, step) {
    return Array.from({ length: count }, (_, index) => String(index * step).padStart(2, '0'));
}

function drumLabel(drum, place) {
    const count = drum.labels.length;
    const index = drum.isEndless ? ((place % count) + count) % count : place;
    return drum.labels[index];
}

// --- Drawing -------------------------------------------------------------

/** Two characters on their drum, `turn` steps away from the lens. Only close to it are they lit. */
function drawNumeral(label, x, turn, inks) {
    const angle = turn * 0.52;
    const focus = Math.exp(-(turn ** 2) * 4.5);
    const opacity = lerp(inks.restOpacity * Math.cos(angle) ** 2, 1, focus);
    const squash = Math.max(0.35, Math.cos(angle));

    const dots = [];
    [...label].forEach((character, index) => {
        for (const cell of SHAPES[character]) {
            dots.push({
                x: x + (cell.x + index * 6 - 3) * DRUM_PITCH,
                y: 100 + Math.sin(angle) * 90 + cell.y * squash * DRUM_PITCH,
                opacity
            });
        }
    });
    drawDots(drumFace, dots, 2.7, focus > 0.6 ? inks.lit : inks.plain);
}

/** Thirteen sparks stream through the lens on a wave while it is dusk. */
function drawStream(seconds, dusk) {
    const sparks = [];
    for (let index = 0; index < 13; index += 1) {
        const along = (index / 13 + seconds * 0.486) % 1;
        sparks.push({
            x: 166 + (along - 0.5) * 292,
            y: 100 + Math.sin(seconds * 9 + index * 1.1) * 17.3,
            opacity: dusk * 0.65
        });
    }
    drawDots(drumFace, sparks, 1.5, SPARK_INK);
}

function drawDrums(seconds, mood) {
    const light = mood.dusk > 0.23 ? LIGHT.warm : LIGHT.blue;
    const darkness = mood.day * (1 - mood.dusk);
    const inks = {
        lit: inkOf(light, darkness),
        plain: { ...inkOf(LIGHT.white, darkness), halo: 0 },
        restOpacity: lerp(0.055, 0.14, darkness)
    };
    const pulse = reducedMotion.matches ? 1 : 0.55 + 0.45 * Math.sin(seconds * 4.5);
    clearCanvas(drumFace);
    drawStream(seconds, mood.dusk);
    drawDots(drumFace, [{ x: 119, y: 92, opacity: pulse }, { x: 119, y: 108, opacity: pulse }], 3, inks.lit);

    for (const drum of drums) {
        const nearest = Math.round(drum.value);
        for (let place = nearest - 2; place <= nearest + 2; place += 1) {
            const label = drumLabel(drum, place);
            if (label) {
                drawNumeral(label, drum.x, place - drum.value, inks);
            }
        }
    }
}

// --- Night and day -------------------------------------------------------

/** Rolling fast brings on some dusk of its own, which lingers for a moment. */
function followSpeed(elapsed) {
    const fastest = Math.max(...drums.map((drum) => Math.abs(drum.velocity)));
    const goal = Math.min(1, fastest * 0.074);
    const rate = goal > sky.glow ? 4.9 : 7.9;
    sky.glow += (goal - sky.glow) * (1 - Math.exp(-rate * elapsed));
}

/** Day breaks or ends once the drum of AM and PM has turned a quarter of the way. */
function followHalfOfDay(now) {
    const isOnItsWay = Math.abs(halfDrum.target - halfDrum.value) < 0.75;
    if (isOnItsWay && sky.to !== halfDrum.target) {
        sky.from = sky.day;
        sky.to = halfDrum.target;
        sky.start = now;
    }
}

function stepDrums(now) {
    followSpeed((now - sky.time) / 1000);
    followHalfOfDay(now);
    sky.time = now;

    const progress = reducedMotion.matches ? 1 : seg(now, sky.start, sky.start + DAY_CHANGE);
    const mood = moodBetween(sky.from, sky.to, progress);
    mood.dusk = Math.max(mood.dusk, sky.glow);
    sky.day = mood.day;
    showMood(drumStage, mood);
    drumShell.style.scale = 1 + 0.014 * mood.dusk;
    drawDrums(now / 1000, mood);
    requestAnimationFrame(stepDrums);
}

// --- Rolling -------------------------------------------------------------

function turnDrum(drum, target) {
    springTo(drum, target);
    const slot = drumSlots[drums.indexOf(drum)];
    slot.ariaValueNow = target;
    slot.ariaValueText = drumLabel(drum, target);
}

/** Rolls hours and minutes on by whole steps, one drum after the other. */
async function rollDrums(hourSteps, minuteSteps) {
    const hour = hourDrum.target + hourSteps;
    const halfDays = Math.floor(hour / 12) - Math.floor(hourDrum.target / 12);
    turnDrum(hourDrum, hour);
    await wait(0.08);
    turnDrum(minuteDrum, minuteDrum.target + minuteSteps);
    await wait(0.08);
    if (halfDays !== 0) {
        turnDrum(halfDrum, 1 - halfDrum.target);
    }
}

function rollOne(drum, step) {
    if (drum === hourDrum) {
        rollDrums(step, 0);
    } else if (drum === minuteDrum) {
        rollDrums(0, step);
    } else {
        turnDrum(halfDrum, Math.min(1, Math.max(0, halfDrum.target + step)));
    }
}

drumSlots.forEach((slot, index) => {
    slot.addEventListener('keydown', (event) => {
        const step = { ArrowUp: 1, ArrowDown: -1 }[event.key];
        if (step) {
            event.preventDefault();
            rollOne(drums[index], step);
        }
    });

    slot.addEventListener('click', (event) => {
        const box = slot.getBoundingClientRect();
        const distance = (event.clientY - box.top) / box.height - 0.5;
        const isOutsideLens = Math.abs(distance) > 0.14;
        if (isOutsideLens && !swipe.isDone) {
            rollOne(drums[index], Math.sign(distance));
        }
    });
});

drumWell.addEventListener('pointerdown', (event) => {
    swipe.from = event.clientY;
    swipe.isDone = false;
});

drumWell.addEventListener('pointermove', (event) => {
    const distance = swipe.from - event.clientY;
    if (event.buttons && !swipe.isDone && Math.abs(distance) > 8) {
        swipe.isDone = true;
        const direction = Math.sign(distance);
        rollDrums(3 * direction, 5 * direction);
    }
});

for (const [drum, start] of [[hourDrum, 9], [minuteDrum, 8], [halfDrum, 0]]) {
    drum.value = start;
    turnDrum(drum, start);
}
requestAnimationFrame(stepDrums);

// --- Self-check ----------------------------------------------------------

console.assert(drumLabel(hourDrum, 12) === '12', 'the hours go round');
console.assert(drumLabel(minuteDrum, -1) === '55', 'the minutes go round backwards too');
console.assert(drumLabel(halfDrum, 2) === undefined, 'AM and PM do not');
