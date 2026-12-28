'use strict';

// Split pill: "Share" stretches into a row of choices by way of a small constellation of dots.
// A choice folds back into one key that says how it went, and the pill then returns to "Share".

const PILL_LOOK = { pitch: 2.39, size: 1.9, burst: 5.6, spin: 1.1, turn: 6 };
const SHARE_WIDTH = 168;
const OPTIONS_WIDTH = 430;
const STATUS_WIDTH = 212;

const pillStage = document.querySelector('#split-pill');
const pillShell = pillStage.querySelector('.shell');
const pillWell = pillStage.querySelector('.well');
const pillPool = pillStage.querySelector('.pool');
const pillBridge = pillStage.querySelector('.bridge');
const pillOptions = pillStage.querySelector('.options');
const pillOptionLens = pillStage.querySelector('.well > .lens');
const pillTrigger = pillStage.querySelector('.trigger');
const pillStatus = pillStage.querySelector('.status');
const pillButtons = pillStage.querySelectorAll('button');
const pillShare = pillTrigger.querySelector('button');
const constellation = openCanvas(pillBridge.querySelector('canvas'));
const statusIcon = openCanvas(pillStatus.querySelector('canvas'));

// --- Drawing -------------------------------------------------------------

function drawPillIcon(button, shape, pitch, ink) {
    const canvas = openCanvas(button.querySelector('canvas'));
    drawDots(canvas, placeShape(SHAPES[shape], 22, 22, pitch), pitch * 0.8, ink);
}

function fadeLayer(layer, opacity) {
    layer.style.opacity = opacity;
    layer.inert = opacity < 1;
}

function layPill(width, mood) {
    showMood(pillStage, mood);
    pillWell.style.width = `${width}px`;
    pillShell.style.scale = 1 + 0.016 * mood.dusk;
}

/** Three turning clusters that spread from the middle, strung on a running wave of dots. */
function drawConstellation(width, dusk, progress) {
    clearCanvas(constellation);
    const time = performance.now() / 1000;
    const spread = inOutCubic(seg(progress, 0.11, 0.82));
    const waves = [[], []];
    for (let index = 0; index < 17; index += 1) {
        const along = index / 16 - 0.5;
        waves[index % 2].push({
            x: 215 + along * lerp(75, width * 0.76, spread),
            y: 28 + Math.sin(index * 0.566 - time * 8.5 - 2.06) * 5.7 * dusk,
            opacity: 0.25 + 0.6 * Math.cos(along * Math.PI)
        });
    }
    const warmInk = inkOf(LIGHT.warm, 0);
    drawDots(constellation, waves[0], 1.8, warmInk);
    drawDots(constellation, waves[1], 1.8, inkOf(LIGHT.violet, 0));

    const radius = 5.8 + 4.8 * Math.sin(Math.PI * spread) ** 1.4;
    for (const place of [-0.31, 0, 0.31]) {
        const centre = { x: 215 + place * width * spread, y: 28 };
        const ring = [];
        for (let index = 0; index < 6; index += 1) {
            const angle = time * 7 + (index * Math.PI) / 3;
            ring.push({ x: centre.x + Math.cos(angle) * radius, y: centre.y + Math.sin(angle) * radius * 0.7 });
        }
        drawDots(constellation, ring, 2.2, warmInk);
        drawDots(constellation, [centre], 3, warmInk);
    }
}

/** progress 0 is the closed "Share" key, 1 the open row of choices. */
function drawPillOpening(progress) {
    const mood = moodBetween(0, 0, progress);
    const width = lerp(SHARE_WIDTH, OPTIONS_WIDTH, threeActs(progress, 0.23, 0.69));
    const optionsOpacity = seg(progress, 0.7, 0.9);
    layPill(width, mood);
    fadeLayer(pillTrigger, 1 - seg(progress, 0.06, 0.25));
    fadeLayer(pillBridge, seg(progress, 0.17, 0.44) * (1 - seg(progress, 0.53, 0.81)));
    fadeLayer(pillOptions, optionsOpacity);
    pillOptionLens.style.opacity = optionsOpacity;
    pillPool.style.opacity = seg(progress, 0.3, 0.6) * (1 - seg(progress, 0.92, 1));
    drawConstellation(width, mood.dusk, progress);
}

function drawPillChoice(button, progress) {
    const mood = moodBetween(0, 1, progress);
    const optionsOpacity = 1 - seg(progress, 0.035, 0.175);
    layPill(lerp(OPTIONS_WIDTH, STATUS_WIDTH, threeActs(progress, 0.23, 0.69)), mood);
    fadeLayer(pillOptions, optionsOpacity);
    pillOptionLens.style.opacity = optionsOpacity;
    pillPool.style.opacity = seg(progress, 0, 0.03);
    fadeLayer(pillStatus, seg(progress, 0.195, 0.335));

    setText(pillStatus.querySelector('span'), progress < 0.635 ? button.dataset.busy : button.dataset.done);
    clearCanvas(statusIcon);
    drawMorph(statusIcon, 22, 22, { from: button.dataset.icon, via: 'orbit', to: 'check' }, progress, PILL_LOOK, dotInk(mood));
}

function drawPillReturn(progress) {
    layPill(lerp(STATUS_WIDTH, SHARE_WIDTH, threeActs(progress, 0.23, 0.69)), moodBetween(1, 0, progress));
    fadeLayer(pillStatus, 1 - seg(progress, 0.3, 0.5));
    fadeLayer(pillTrigger, seg(progress, 0.5, 0.7));
}

// --- Behaviour -----------------------------------------------------------

/** A layer that fades out takes the keyboard focus with it, so hand it on. */
function passFocus(button) {
    // The browser drops the focus from an inert layer only with its next frame.
    const isLost = document.activeElement === document.body || document.activeElement.closest('[inert]');
    if (isLost) {
        button.focus({ preventScroll: true });
    }
}

async function openPill() {
    await run(1.15, drawPillOpening);
    passFocus(pillButtons[0]);
}

async function closePill() {
    await run(1.15, (progress) => drawPillOpening(1 - progress));
    passFocus(pillShare);
}

async function choosePillOption(button) {
    await run(1.55, (progress) => drawPillChoice(button, progress));
    await wait(1.6);
    await run(1.15, drawPillReturn);
    passFocus(pillShare);
}

for (const button of pillButtons) {
    if (button === pillShare) {
        button.addEventListener('click', openPill);
    } else if (button.dataset.icon) {
        button.addEventListener('click', () => choosePillOption(button));
    } else {
        button.addEventListener('click', closePill);
    }
}

drawPillIcon(pillShare, 'share', PILL_LOOK.pitch, inkOf(LIGHT.blue, 0));
drawPillIcon(pillButtons[0], 'link', 2.27, inkOf(LIGHT.blue, 0));
drawPillIcon(pillButtons[1], 'airdrop', 2.27, { ...IDLE_INK, core: [80, 84, 120] });
drawPillIcon(pillButtons[2], 'send', 2.27, { ...IDLE_INK, core: [80, 84, 120] });
drawPillIcon(pillButtons[3], 'close', 1.875, { ...IDLE_INK, core: [104, 104, 108] });
fadeLayer(pillStatus, 0);
drawPillOpening(0);
