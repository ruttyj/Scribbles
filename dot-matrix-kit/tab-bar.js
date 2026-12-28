'use strict';

// Floating tab bar: the lens slides to the chosen tab while its icon flies apart and lands as the new one.
// Sparks trail behind it, and a ripple of light runs over the other icons.

const TAB_ICONS = ['home', 'search', 'inbox', 'ai', 'profile'];
const TAB_STEP = 89.6;
const TAB_LOOK = { pitch: 2.65, size: 2.05, burst: 7, spin: 1.1, turn: 0 };
const TAB_SECONDS = 1.35;
const RIPPLE_START = 1.265;
const RIPPLE_STEP = 0.117;

const tabStage = document.querySelector('#tab-bar');
const tabShell = tabStage.querySelector('.shell');
const tabLens = tabStage.querySelector('.lens');
const tabButtons = tabStage.querySelectorAll('button');
const tabBadge = tabStage.querySelector('.badge');
const [idleIcons, litIcons] = Array.from(tabStage.querySelectorAll('canvas'), openCanvas);

const tabBar = { active: 0, isMoving: false, dusk: 0 };

function tabCentre(position) {
    return 50.8 + position * TAB_STEP;
}

/** The resting icons; the lens covers the active one. `ripple` is how many tabs the light has run outwards. */
function drawIdleIcons(ripple) {
    clearCanvas(idleIcons);
    const restInk = { ...IDLE_INK, core: mixColours(IDLE_INK.core, [94, 90, 100], tabBar.dusk) };
    const flashInk = { ...inkOf(LIGHT.blue, 0), halo: 0.09 };
    TAB_ICONS.forEach((icon, index) => {
        const dots = placeShape(SHAPES[`${icon}Off`], tabCentre(index), 22, 2.63);
        drawDots(idleIcons, dots, 2, restInk);

        const distance = Math.abs(index - tabBar.active);
        const opacity = 0.9 * seg(Math.abs(distance - ripple), 0.85, 0);
        drawDots(idleIcons, dots.map((dot) => ({ ...dot, opacity })), 2, flashInk);
    });
}

/** Eight sparks on a running wave behind the lens, violet and orange by turns. */
function drawTrail(x, direction, dusk) {
    const time = performance.now() / 1000;
    for (let index = 0; index < 8; index += 1) {
        const spark = {
            x: x - direction * (22.7 + index * 6.67),
            y: 22 + (5.4 + index * 0.56) * Math.sin(index * 1.25 + time * 15 + 1.4),
            opacity: 0.85 * seg(dusk, 0.3, 0.8) * (1 - index / 9)
        };
        drawDots(litIcons, [spark], 1.7, inkOf(index % 2 === 0 ? LIGHT.violet : LIGHT.warm, 0));
    }
}

function drawTabs(from, to, progress) {
    const mood = moodBetween(0, 0, progress);
    const position = lerp(from, to, threeActs(progress, 0.23, 0.7));
    const speed = Math.sin(Math.PI * seg(progress, 0, 0.255)) ** 1.15 + Math.sin(Math.PI * seg(progress, 0.685, 1));
    const dip = 1 - 0.047 * Math.sin(Math.PI * seg(progress, 0, 0.14));

    tabBar.dusk = mood.dusk;
    showMood(tabStage, mood);
    tabShell.style.scale = 1 + 0.013 * mood.dusk;
    tabLens.style.translate = `${(position * TAB_STEP).toFixed(2)}px`;
    tabLens.style.scale = `${dip * (1 + 0.14 * speed)} ${dip * (1 - 0.06 * speed)}`;

    clearCanvas(litIcons);
    const morph = { from: `${TAB_ICONS[from]}On`, via: 'warp', to: `${TAB_ICONS[to]}On` };
    drawTrail(tabCentre(position), Math.sign(to - from), mood.dusk);
    drawMorph(litIcons, tabCentre(position), 22, morph, progress, TAB_LOOK, dotInk(mood));

    // The lens hides the light beside the Inbox while it slides over it.
    const isLensAtInbox = Math.abs(position - 2) < 0.6;
    tabBadge.style.visibility = isLensAtInbox && progress < 0.95 ? 'hidden' : 'visible';
}

async function chooseTab(index) {
    if (tabBar.isMoving || index === tabBar.active) {
        return;
    }

    const from = tabBar.active;
    tabBar.isMoving = true;
    tabBar.active = index;
    markActiveTab();
    run(RIPPLE_START + RIPPLE_STEP * 5, (progress) => {
        drawIdleIcons(progress * (RIPPLE_START / RIPPLE_STEP + 5) - RIPPLE_START / RIPPLE_STEP);
    });
    await run(TAB_SECONDS, (progress) => drawTabs(from, index, progress));
    tabBar.isMoving = false;
}

function markActiveTab() {
    tabButtons.forEach((button, index) => {
        button.ariaCurrent = index === tabBar.active ? 'page' : null;
    });
}

tabButtons.forEach((button, index) => {
    button.addEventListener('click', () => chooseTab(index));
});

markActiveTab();
drawIdleIcons(-9);
drawTabs(0, 0, 1);
