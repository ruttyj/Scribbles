'use strict';

// Dot-matrix drawing: the shapes, lit dots, and dots flying from one shape into the next.

// --- Shapes --------------------------------------------------------------

// '/' ends a row, '#' is a lit dot. Read dot by dot from the reel, except searchOn, aiOn, 3, 6 and 7:
// the reel never shows those clearly, so they are drawn in the same style.
const SHAPE_ROWS = {
    homeOff: '....#..../...#.#.../..#...#../.#.....#./#.......#/.#.....#./.#..#..#./.#.#.#.#./.###.###.',
    homeOn: '....#..../...###.../..#####../.#######./#########/.#######./.##...##./.##...##./.##...##.',
    searchOff: '..####.../.#....#../#......#./#......#./#......#./.#....#../..####.#./.......#./........#',
    searchOn: '..####.../.######../########./########./########./.######../..####.#./.......#./........#',
    inboxOff: '.#######./#.......#/#.......#/#.......#/###...###/#..###..#/#.......#/.#######.',
    inboxOn: '.#######./#########/##.....##/##.....##/####.####/#########/#########/.#######.',
    aiOff: '....#..../...#.#.../...#.#.../.##...##./#.......#/.##...##./...#.#.../...#.#.../....#....',
    aiOn: '....#..../...###.../...###.../.#######./#########/.#######./...###.../...###.../....#....',
    profileOff: '...###.../..#...#../..#...#../...###.../........./..#####../.#.....#./#.......#/#########',
    profileOn: '...###.../..#####../..#####../...###.../........./..#####../.#######./#########/#########',

    share: '....#..../...###.../..#.#.#../....#..../#...#...#/#...#...#/#.......#/.#######.',
    link: '....####./...#....#/...#....#/..###..#./.#..###../#....#.../#....#.../.####....',
    airdrop: '..#####../.#.....#./#..###..#/#.#...#.#/#...#...#/..#...#../...#.#.../....#....',
    send: '.......##/.....####/...######/.####.##./###..##../...###.../....##.../.....#...',
    close: '#.......#/.#.....#./..#...#../...#.#.../....#..../...#.#.../..#...#../.#.....#./#.......#',
    check: '........#/.......##/......##./#....##../##..##.../.####..../..##.....',

    document: '#####../#....#./#.....#/#.###.#/#.....#/#.###.#/#.....#/#.....#/#######',
    rocket: '......###/.....####/....####./..#####../.#####.../#.##...../.##.#..../#...#....',
    moon: '...###.../.####..../####...../####...#./####...../#####..../.#######./..#####..',
    sun: '....#..../.#..#..#./..#####../#########/..#####../.#..#..#./....#....',

    pin: '.#####./..###../..###../.#####./#######/...#.../...#.../...#...',
    edit: '......##/.....###/....###./...###../..###.../.###..../.##...../##......',
    trash: '..#####../#########/.#.....#./.#.#.#.#./.#.#.#.#./.#.#.#.#./.#.....#./..#####..',

    card: '.#######./#########/##.....##/#########/##.....##/##.###.##/#########/.#######.',
    alert: '....#..../...###.../...#.#.../..##.##../..##.##../.###.###./.###.###./#########',

    // In-between shapes of the morphs. Orbit and vortex turn while they are shown.
    warp: '....#..../..#####../.#######./#########/.#######./..#####../....#....',
    orbit: '..#####../.#.....#./#..#.#..#/#...#...#/#..#.#..#/.#.....#./..#####..',
    vortex: '..###..../.##..##../##....#../#..##..#./#..##..#./..#....##/..##..##./....###..',
    horizon: '....#..../...###.../..#####../#########/.#######./..#####../...###...',

    0: '.###./#...#/#..##/#.#.#/##..#/#...#/.###.',
    1: '..#../.##../..#../..#../..#../..#../.###.',
    2: '.###./#...#/....#/...#./..#../.#.../#####',
    3: '####./....#/....#/.###./....#/....#/####.',
    4: '...#./..##./.#.#./#..#./#####/...#./...#.',
    5: '#####/#..../####./....#/....#/#...#/.###.',
    6: '..##./.#.../#..../####./#...#/#...#/.###.',
    7: '#####/....#/...#./..#../.#.../.#.../.#...',
    8: '.###./#...#/#...#/.###./#...#/#...#/.###.',
    9: '.###./#...#/#...#/.####/....#/...#./.##..',
    A: '.###./#...#/#...#/#####/#...#/#...#/#...#',
    M: '#...#/##.##/#.#.#/#.#.#/#...#/#...#/#...#',
    P: '####./#...#/#...#/####./#..../#..../#....'
};

/** A fixed, scattered number 0..1 for every whole number. */
function scatter(number) {
    const wave = Math.sin(number * 127.1 + 11.7) * 43758.5453;
    return wave - Math.floor(wave);
}

/** Lit cells as { x, y }, counted in dots from the shape's centre. */
function readShape(picture) {
    const rows = picture.split('/');
    const cells = [];
    rows.forEach((row, rowIndex) => {
        for (let column = 0; column < row.length; column += 1) {
            if (row[column] === '#') {
                cells.push({ x: column - (row.length - 1) / 2, y: rowIndex - (rows.length - 1) / 2 });
            }
        }
    });

    // Morphs send the nth dot of one shape to the nth of the next, so the order must not follow the rows.
    const rank = (cell) => scatter(cell.x + cell.y * 10);
    return cells.sort((a, b) => rank(a) - rank(b));
}

const SHAPES = {};
for (const [name, picture] of Object.entries(SHAPE_ROWS)) {
    SHAPES[name] = readShape(picture);
}

// --- Canvas --------------------------------------------------------------

/** One bitmap pixel per screen pixel; drawing still counts in CSS pixels. */
function openCanvas(canvas) {
    const ratio = window.devicePixelRatio;
    canvas.style.width = `${canvas.width}px`;
    canvas.style.height = `${canvas.height}px`;
    canvas.width *= ratio;
    canvas.height *= ratio;

    const context = canvas.getContext('2d');
    context.scale(ratio, ratio);
    return context;
}

function clearCanvas(context) {
    context.clearRect(0, 0, context.canvas.width, context.canvas.height);
}

// --- Lit dots ------------------------------------------------------------

const LIGHT = {
    blue: { core: [218, 231, 255], halo: [122, 151, 252] },
    violet: { core: [214, 190, 255], halo: [140, 90, 255] },
    warm: { core: [255, 214, 184], halo: [255, 164, 113] },
    white: { core: [226, 222, 234], halo: [226, 222, 234] },
    green: { core: [110, 247, 185], halo: [38, 214, 144] },
    red: { core: [255, 138, 140], halo: [240, 60, 67] },
    dark: { core: [28, 26, 36], halo: [28, 26, 36] }
};

/** Dots of icons that are switched off. */
const IDLE_INK = { core: [63, 63, 71], haloColour: [0, 0, 0], halo: 0, swell: 1 };

const haloPictures = new Map();

function haloPicture(colour) {
    const key = colour.map(Math.round).join(',');
    if (haloPictures.has(key)) {
        return haloPictures.get(key);
    }

    const picture = document.createElement('canvas');
    picture.width = 64;
    picture.height = 64;
    const context = picture.getContext('2d');
    const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
    const stops = [[0, 1], [0.28, 0.67], [0.42, 0.45], [0.58, 0.27], [0.77, 0.11], [1, 0]];
    for (const [place, share] of stops) {
        gradient.addColorStop(place, `rgba(${key}, ${share})`);
    }
    context.fillStyle = gradient;
    context.fillRect(0, 0, 64, 64);
    haloPictures.set(key, picture);
    return picture;
}

function mixColours(from, to, share) {
    return from.map((channel, index) => lerp(channel, to[index], share));
}

function mixLights(from, to, share) {
    return { core: mixColours(from.core, to.core, share), halo: mixColours(from.halo, to.halo, share) };
}

/**
 * The ink for dots of a light, `darkness` on its way to dark dots on a day surface.
 * `halo` is how brightly the dots shine on their surroundings, `swell` how much larger dark dots are drawn.
 */
function inkOf(light, darkness) {
    return {
        core: mixColours(light.core, LIGHT.dark.core, darkness),
        haloColour: light.halo,
        halo: 0.36 * (1 - darkness),
        swell: 1 + 0.1 * darkness
    };
}

/** How dots of a light look in a mood: they warm up as dusk falls. While the day breaks they fade away, and dark dots take over. */
function dotInk(mood, light = LIGHT.blue) {
    const daylight = mood.day * (1 - mood.dusk);
    if (daylight > 0.42) {
        return { ...inkOf(LIGHT.dark, 1), opacity: seg(daylight, 0.4, 0.97) };
    }

    // In steps, so that only a few halo pictures are ever made.
    const warmth = Math.round(seg(mood.dusk, 0.28, 0.5) * 8) / 8;
    return { ...inkOf(mixLights(light, LIGHT.warm, warmth), 0), opacity: 1 - seg(daylight, 0.22, 0.44) };
}

/**
 * Draws dots of diameter `size`. A dot may carry its own `opacity`, and so may the ink.
 * Every dot shines on the ones drawn before it, row by row, so a dense shape takes on the colour of the shine
 * while the dots of a thin line stay white.
 */
function drawDots(context, dots, size, ink) {
    const reach = size * 3.2;
    const picture = haloPicture(ink.haloColour);
    context.fillStyle = `rgb(${ink.core.map(Math.round).join(',')})`;
    for (const dot of dots.toSorted((a, b) => a.y - b.y)) {
        const opacity = (dot.opacity ?? 1) * (ink.opacity ?? 1);
        // The shine of a dim dot fades faster than the dot itself.
        const shine = ink.halo * opacity ** 2;
        if (shine > 0.004) {
            context.globalAlpha = shine;
            context.drawImage(picture, dot.x - reach, dot.y - reach, reach * 2, reach * 2);
        }

        context.globalAlpha = opacity;
        context.beginPath();
        context.arc(dot.x, dot.y, (size * ink.swell) / 2, 0, Math.PI * 2);
        context.fill();
    }
    context.globalAlpha = 1;
}

/** Dots of a resting shape around (x, y), `pitch` apart. */
function placeShape(shape, x, y, pitch) {
    return shape.map((cell) => ({ x: x + cell.x * pitch, y: y + cell.y * pitch }));
}

// --- Morphs --------------------------------------------------------------

function turnShape(shape, angle) {
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    return shape.map((cell) => ({ x: cell.x * cosine - cell.y * sine, y: cell.x * sine + cell.y * cosine }));
}

/**
 * Dots on their way from one shape to the other, around (0, 0) in CSS pixels. Each leaves in its own time and flies
 * straight, while all of them swing `burst` pixels out and `spin` radians round. Spare dots fade in or out on the way.
 */
function flyDots(from, to, share, { pitch, burst, spin }) {
    const dots = [];
    for (let index = 0; index < Math.max(from.length, to.length); index += 1) {
        const start = from[index % from.length];
        const end = to[index % to.length];
        const delay = 0.13 * scatter(index);
        const flown = seg(share, delay, delay + 0.87);
        const x = lerp(start.x, end.x, smoothstep(flown)) * pitch;
        const y = lerp(start.y, end.y, smoothstep(flown)) * pitch;

        const swing = Math.sin(Math.PI * flown);
        const angle = Math.atan2(y, x) + spin * swing;
        const radius = Math.hypot(x, y) + burst * swing;

        let opacity = 1 - 0.3 * swing;
        if (index >= from.length) {
            opacity *= flown;
        }
        if (index >= to.length) {
            opacity *= 1 - flown;
        }
        dots.push({ x: Math.cos(angle) * radius, y: Math.sin(angle) * radius, opacity });
    }
    return dots;
}

/**
 * Draws `from` turning into `to` by way of the shape `via`, centred on (x, y).
 * look: { pitch, size, burst, spin, turn }, where `turn` is how fast the middle shape rotates, in radians a second.
 */
function drawMorph(context, x, y, morph, progress, look, ink) {
    const middle = turnShape(SHAPES[morph.via], (performance.now() / 1000) * look.turn);
    let dots;
    if (progress < 0.5) {
        dots = flyDots(SHAPES[morph.from], middle, seg(progress, 0.025, 0.35), look);
    } else {
        // On the second flight they swing the other way, and further.
        dots = flyDots(middle, SHAPES[morph.to], seg(progress, 0.615, 0.945), { ...look, spin: look.spin * -1.75 });
    }

    for (const dot of dots) {
        dot.x += x;
        dot.y += y;
    }
    drawDots(context, dots, look.size, ink);
}
