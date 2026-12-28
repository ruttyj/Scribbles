'use strict';

// Floating tab bar: the lens slides to the chosen tab while its icon flies apart and lands as the new one.

const TAB_ICONS = ['home', 'search', 'inbox', 'ai', 'profile'];
const TAB_STEP = 89.6;
const TAB_LOOK = { pitch: 2.65, size: 2.05, burst: 6, spin: 1 };
const TAB_SECONDS = 1.35;
const RIPPLE_START = 1.26;
const RIPPLE_STEP = 0.118;

const tabStage = document.querySelector('#tab-bar');
const tabShell = tabStage.querySelector('.shell');
const tabLens = tabStage.querySelector('.lens');
const tabButtons = tabStage.querySelectorAll('button');
const [idleIcons, litIcons] = Array.from(tabStage.querySelectorAll('canvas'), openCanvas);

const tabBar = { active: 0, isMoving: false };

function tabCentre(position) {
    return 50.8 + position * TAB_STEP;
}

/** The resting icons; the lens covers the active one. `ripple` is how many tabs the light has run outwards. */
function drawIdleIcons(ripple) {
    clearCanvas(idleIcons);
    TAB_ICONS.forEach((icon, index) => {
        const distance = Math.abs(index - tabBar.active);
        const flash = Math.exp(-(((distance - ripple) * 1.6) ** 2));
        const dots = placeShape(SHAPES[`${icon}Off`], tabCentre(index), 22, 2.63);
        drawDots(idleIcons, dots, 1.9, IDLE_INK);
        drawDots(idleIcons, dots.map((dot) => ({ ...dot, opacity: flash * 0.8 })), 1.9, dotInk({ day: 0, dusk: 0 }));
    });
}

function drawTabs(from, to, progress) {
    const mood = { day: 0, dusk: duskBell(progress) };
    const position = lerp(from, to, threeActs(progress, 0.23, 0.7));
    const speed = Math.sin(Math.PI * seg(progress, 0, 0.255)) ** 1.15 + Math.sin(Math.PI * seg(progress, 0.685, 1));
    const dip = 1 - 0.047 * Math.sin(Math.PI * seg(progress, 0, 0.14));

    showMood(tabStage, mood);
    tabShell.style.scale = 1 + 0.013 * mood.dusk;
    tabLens.style.translate = `${(position * TAB_STEP).toFixed(2)}px`;
    tabLens.style.scale = `${dip * (1 + 0.14 * speed)} ${dip * (1 - 0.06 * speed)}`;

    clearCanvas(litIcons);
    const morph = { from: `${TAB_ICONS[from]}On`, via: 'warp', to: `${TAB_ICONS[to]}On` };
    const look = { ...TAB_LOOK, spin: TAB_LOOK.spin * Math.sign(to - from) };
    drawMorph(litIcons, tabCentre(position), 22, morph, progress, look, dotInk(mood));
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
        if (index === tabBar.active) {
            button.setAttribute('aria-current', 'page');
        } else {
            button.removeAttribute('aria-current');
        }
    });
}

tabButtons.forEach((button, index) => {
    button.addEventListener('click', () => chooseTab(index));
});

markActiveTab();
drawIdleIcons(-9);
drawTabs(0, 0, 1);
