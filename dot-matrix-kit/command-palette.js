'use strict';

// Command palette: the lens springs to the chosen row, a scanning light runs under the search line,
// and the key at the top left turns from the row's icon into a spiral and then a check mark.

const KEY_LOOK = { pitch: 2.55, size: 1.95, burst: 4.6, spin: 1 };
const ROW_HEIGHT = 44;

const paletteStage = document.querySelector('#command-palette');
const paletteShell = paletteStage.querySelector('.shell');
const paletteStatus = paletteStage.querySelector('output');
const paletteLens = paletteStage.querySelector('.rows .lens');
const paletteRows = paletteStage.querySelectorAll('button');
const [keyIcon, scanLine] = Array.from(paletteStage.querySelectorAll('canvas'), openCanvas);

const palette = { day: 0, isMoving: false };
const rowSpring = { value: 0, velocity: 0, stiffness: 420, damping: 38, draw: placeRowLens };

function placeRowLens() {
    paletteLens.style.translate = `0 ${(rowSpring.value * ROW_HEIGHT).toFixed(2)}px`;
}

function drawKeyIcon(morph, progress, look, ink) {
    clearCanvas(keyIcon);
    drawMorph(keyIcon, 21, 21, morph, progress, look, ink);
}

/** Fifty dots under the search line, lit around a head that runs from left to right. */
function drawScanLine(progress, ink) {
    clearCanvas(scanLine);
    const scan = seg(progress, 0.12, 0.88);
    const head = lerp(27, 405, inOutCubic(scan));
    const dots = [];
    for (let index = 0; index < 50; index += 1) {
        const x = 18.7 + index * 7.95;
        const nearness = Math.exp(-(((x - head) / 40) ** 2));
        dots.push({ x, y: 6, opacity: Math.sin(Math.PI * scan) * nearness });
    }
    drawDots(scanLine, dots, 2, ink);
}

function drawCommand(row, morph, look, dayFrom, dayTo, progress) {
    const mood = { day: lerp(dayFrom, dayTo, dayCurve(progress)), dusk: duskBell(progress) };
    const light = morph.to === 'check' && progress > 0.5 ? LIGHT.green : LIGHT.blue;
    showMood(paletteStage, mood);
    paletteShell.style.scale = 1 + 0.012 * mood.dusk;
    paletteStatus.textContent = progress < 0.7 ? row.dataset.busy : row.dataset.done;
    drawKeyIcon(morph, progress, look, dotInk(mood, light));
    drawScanLine(progress, dotInk(mood));
}

function markActiveRow(active) {
    for (const row of paletteRows) {
        row.classList.toggle('is-active', row === active);
    }
}

async function runCommand(row, index) {
    if (palette.isMoving) {
        return;
    }

    palette.isMoving = true;
    markActiveRow(row);
    springTo(rowSpring, index);

    if (row.dataset.icon === 'moon') {
        await switchDaylight(row);
    } else {
        await carryOut(row);
    }
    palette.isMoving = false;
}

async function carryOut(row) {
    const morph = { from: row.dataset.icon, via: 'vortex', to: 'check' };
    const look = { ...KEY_LOOK, turns: true };
    await run(1.6, (progress) => drawCommand(row, morph, look, palette.day, palette.day, progress));
    await wait(1.15);

    paletteStatus.textContent = '';
    const mood = { day: palette.day, dusk: 0 };
    await run(0.4, (progress) => {
        clearCanvas(keyIcon);
        const dots = flyDots(SHAPES.check, SHAPES[row.dataset.icon], progress, KEY_LOOK);
        dots.forEach((dot) => { dot.x += 21; dot.y += 21; });
        drawDots(keyIcon, dots, KEY_LOOK.size, dotInk(mood, mixLights(LIGHT.green, LIGHT.blue, seg(progress, 0, 0.3))));
    });
}

async function switchDaylight(row) {
    const dayFrom = palette.day;
    const dayTo = 1 - dayFrom;
    const [from, to] = dayTo === 1 ? ['moon', 'sun'] : ['sun', 'moon'];
    row.dataset.done = dayTo === 1 ? 'Ceramic Light' : 'Obsidian Night';
    await run(1.6, (progress) => drawCommand(row, { from, via: 'horizon', to }, KEY_LOOK, dayFrom, dayTo, progress));
    palette.day = dayTo;
    await wait(0.5);
    paletteStatus.textContent = '';
}

paletteRows.forEach((row, index) => {
    row.addEventListener('click', () => runCommand(row, index));
});

markActiveRow(paletteRows[0]);
showMood(paletteStage, { day: 0, dusk: 0 });
drawKeyIcon({ from: 'document', via: 'vortex', to: 'check' }, 0, KEY_LOOK, dotInk({ day: 0, dusk: 0 }));
