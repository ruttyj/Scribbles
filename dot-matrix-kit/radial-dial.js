'use strict';

// Radial context dial: the chosen item is pulled into the orb, the ring folds away and the orb reports.
// The dial then opens again by itself, with the next item armed.

const DIAL_ITEMS = [
    { icon: 'pin', x: 0, y: -83.5 },
    { icon: 'edit', x: 78, y: -8.1 },
    { icon: 'trash', x: 0, y: 63.2 },
    { icon: 'share', x: -79.4, y: -8.1 }
];
const DIAL_ICON = { pitch: 2.63, size: 2 };
const ORB_LOOK = { pitch: 2.49, size: 1.9, burst: 5.6, spin: 1.1 };
const RING_FOLDED = 0.56;
const ARC_RADIUS = 112.8;

const dialStage = document.querySelector('#radial-dial');
const dialRing = dialStage.querySelector('.ring');
const dialHub = dialStage.querySelector('.hub');
const dialTag = dialStage.querySelector('output');
const dialButtons = dialStage.querySelectorAll('button');
const ringFace = openCanvas(dialRing.querySelector('canvas'));
const orbIcon = openCanvas(dialHub.querySelector('canvas'));

const dial = { armed: 0, isMoving: false };

// --- Ring face -----------------------------------------------------------

/** The face of the ring: 24 ticks along the rim and a faint circle through the icons. */
function drawTicks() {
    ringFace.lineWidth = 1;
    for (let index = 0; index < 24; index += 1) {
        const isLong = index % 6 === 0;
        const [inner, outer] = isLong ? [107, 116] : [110.5, 115.5];
        const angle = (index * Math.PI) / 12;
        ringFace.strokeStyle = isLong ? 'rgb(255 255 255 / .09)' : 'rgb(255 255 255 / .05)';
        ringFace.beginPath();
        ringFace.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
        ringFace.lineTo(Math.cos(angle) * outer, Math.sin(angle) * outer);
        ringFace.stroke();
    }

    ringFace.strokeStyle = 'rgb(255 255 255 / .02)';
    ringFace.beginPath();
    ringFace.arc(0, 0, 84, 0, Math.PI * 2);
    ringFace.stroke();
}

function drawPoolOfLight(x, y, radius, colour, strength) {
    const pool = ringFace.createRadialGradient(x, y, 0, x, y, radius);
    const stops = [[0, 1], [0.4, 0.46], [0.7, 0.14], [1, 0]];
    for (const [place, share] of stops) {
        pool.addColorStop(place, `rgb(${colour} / ${share * strength})`);
    }
    ringFace.fillStyle = pool;
    ringFace.beginPath();
    ringFace.arc(0, 0, ARC_RADIUS, 0, Math.PI * 2);
    ringFace.fill();
}

/** The light over the armed item: a glow in its sector, up to a bright arc along the rim. */
function drawArmedLight(warmth) {
    const angle = (dial.armed - 1) * (Math.PI / 2);
    const x = Math.cos(angle);
    const y = Math.sin(angle);
    drawPoolOfLight(x * 90, y * 90, 89, '124 151 255', 0.24 * (1 - warmth));
    drawPoolOfLight(x * 118, y * 118, 126, '108 84 178', 0.31 * warmth);
    drawPoolOfLight(x * 85, y * 85, 62, '200 84 0', 0.17 * warmth);

    ringFace.strokeStyle = `rgb(${mixColours(LIGHT.blue.core, [215, 197, 192], warmth).join(' ')})`;
    ringFace.lineWidth = 2.2;
    ringFace.lineCap = 'round';
    ringFace.beginPath();
    ringFace.arc(0, 0, ARC_RADIUS, angle - 0.56, angle + 0.56);
    ringFace.stroke();
    ringFace.lineCap = 'butt';
}

/** Fourteen sparks circle the hub, closer the deeper the dusk. */
function drawSparks(dusk, ink) {
    const radius = 80 - 23 * dusk;
    const turn = (performance.now() / 1000) * 5.5;
    const sparks = [];
    for (let index = 0; index < 14; index += 1) {
        const angle = turn + (index * Math.PI) / 7;
        sparks.push({ x: Math.cos(angle) * radius, y: Math.sin(angle) * radius, opacity: dusk });
    }
    drawDots(ringFace, sparks, 1.8, ink);
}

/** `pull` is how far the armed icon has been drawn into the orb, `others` how visible the resting ones are. */
function drawRingFace(mood, pull, others) {
    const ink = dotInk({ day: 0, dusk: mood.dusk });
    clearCanvas(ringFace);
    ringFace.save();
    ringFace.translate(120, 120);
    drawTicks();
    drawArmedLight(seg(mood.dusk, 0.28, 0.5));
    drawSparks(mood.dusk, ink);

    DIAL_ITEMS.forEach((item, index) => {
        const dots = placeShape(SHAPES[item.icon], item.x, item.y, DIAL_ICON.pitch);
        if (index === dial.armed) {
            const pulled = turnShape(dots, pull * 0.72);
            pulled.forEach((dot) => { dot.x *= 1 - pull; dot.y *= 1 - pull; });
            drawDots(ringFace, pulled, DIAL_ICON.size, ink);
        } else {
            dots.forEach((dot) => { dot.opacity = others; });
            drawDots(ringFace, dots, DIAL_ICON.size, IDLE_INK);
        }
    });
    ringFace.restore();
}

// --- Closing and opening -------------------------------------------------

function layDial(mood, ringScale, ringOpacity, labels) {
    showMood(dialStage, mood);
    dialRing.style.scale = ringScale;
    dialRing.style.opacity = ringOpacity;
    dialRing.style.setProperty('--labels', labels);
    dialHub.style.scale = 1 + 0.035 * mood.dusk;
}

function drawOrb(morph, progress, turn, mood) {
    clearCanvas(orbIcon);
    drawMorph(orbIcon, 30, 30, morph, progress, { ...ORB_LOOK, turn }, dotInk(mood));
}

function drawDialClosing(progress) {
    const mood = moodBetween(0, 1, progress);
    const ringScale = lerp(1, RING_FOLDED, threeActs(progress, 0.24, 0.7));
    layDial(mood, ringScale, 1 - seg(progress, 0.7, 0.9), 1 - seg(progress, 0.04, 0.18));
    drawRingFace(mood, inOutCubic(seg(progress, 0, 0.34)), 1 - seg(progress, 0.1, 0.33));
    drawOrb({ from: 'close', via: 'orbit', to: 'check' }, progress, 7, mood);

    const isDone = progress >= 0.695;
    const { busy, done } = dialButtons[dial.armed].dataset;
    setText(dialTag, isDone ? done : busy);
    dialTag.classList.toggle('is-done', isDone);
}

function drawDialOpening(progress) {
    const mood = moodBetween(1, 0, progress);
    const ringScale = lerp(RING_FOLDED, 1, threeActs(progress, 0.24, 0.7));
    layDial(mood, ringScale, seg(progress, 0.26, 0.72), seg(progress, 0.72, 0.92));
    drawRingFace(mood, 0, 1);
    drawOrb({ from: 'check', via: 'orbit', to: 'close' }, progress, 0, mood);
}

function armItem(index) {
    dial.armed = index;
    dialButtons.forEach((button, place) => button.classList.toggle('is-armed', place === index));
}

async function chooseDialItem(index) {
    if (dial.isMoving) {
        return;
    }

    dial.isMoving = true;
    armItem(index);
    await run(1.5, drawDialClosing);
    await wait(0.72);
    setText(dialTag, '');
    armItem((index + 1) % DIAL_ITEMS.length);
    await run(1.2, drawDialOpening);
    dial.isMoving = false;
}

dialButtons.forEach((button, index) => {
    button.addEventListener('click', () => chooseDialItem(index));
});

armItem(0);
drawDialOpening(1);
