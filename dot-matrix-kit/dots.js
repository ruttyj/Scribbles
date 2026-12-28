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
    vortex: '..###..../.##..##../##....#../.#..##..#/.#..##..#/..#....##/..##..##./....###..',
    horizon: '..#.#.#../...###.../..#####../#########/.#######./..#####../...###...',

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
    return cells;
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
    warm: { core: [255, 216, 194], halo: [255, 138, 66] },
    peach: { core: [255, 216, 194], halo: [255, 167, 130] },
    white: { core: [226, 222, 234], halo: [226, 222, 234] },
    green: { core: [98, 235, 165], halo: [30, 190, 110] },
    red: { core: [255, 110, 110], halo: [235, 40, 50] },
    dark: { core: [30, 24, 23], halo: [30, 24, 23] }
};

/** Dots of icons that are switched off. */
const IDLE_INK = { core: [54, 54, 60], haloColour: [0, 0, 0], halo: 0, swell: 1 };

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
        swell: 1 + 0.15 * darkness
    };
}

/** How dots of a light look in a mood: they warm up as dusk falls and turn dark in daylight. */
function dotInk(mood, light = LIGHT.blue) {
    // In steps, so that only a few halo pictures are ever made.
    const warmth = Math.round(seg(mood.dusk, 0.28, 0.5) * 8) / 8;
    return inkOf(mixLights(light, LIGHT.warm, warmth), seg(mood.day * (1 - mood.dusk), 0.33, 0.64));
}

/** Draws dots of diameter `size`. A dot may carry its own `opacity`. */
function drawDots(context, dots, size, ink) {
    const reach = size * 3.2;
    const picture = haloPicture(ink.haloColour);
    for (const dot of dots) {
        // The shine of a dim dot fades faster than the dot itself.
        const shine = ink.halo * (dot.opacity ?? 1) ** 2;
        if (shine > 0.004) {
            context.globalAlpha = shine;
            context.drawImage(picture, dot.x - reach, dot.y - reach, reach * 2, reach * 2);
        }
    }

    context.fillStyle = `rgb(${ink.core.map(Math.round).join(',')})`;
    for (const dot of dots) {
        context.globalAlpha = dot.opacity ?? 1;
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

/** A fixed, scattered number 0..1 for dot `index`. */
function scatter(index) {
    const wave = Math.sin(index * 127.1 + 11.7) * 43758.5453;
    return wave - Math.floor(wave);
}

function turnShape(shape, angle) {
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    return shape.map((cell) => ({ x: cell.x * cosine - cell.y * sine, y: cell.x * sine + cell.y * cosine }));
}

/**
 * A shape blown apart: `cloud` 0 is the shape itself, 1 is a loose cloud of its dots around (0, 0) in CSS pixels.
 * Each dot leaves in its own time, swirls by about `spin` radians and ends about `burst` pixels further out.
 */
function blowApart(shape, cloud, { pitch, burst, spin }) {
    return shape.map((cell, index) => {
        const delay = scatter(index) * 0.3;
        const share = seg(cloud, delay, delay + 0.7);
        const eased = share * (2 - share);
        const angle = Math.atan2(cell.y, cell.x) + spin * eased * (0.6 + 0.8 * scatter(index + 50));
        const radius = Math.hypot(cell.x, cell.y) * pitch + burst * eased * 2 * scatter(index + 90);
        return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
    });
}

/** Dots of shape `from` on their way to `to`. The shapes change places as a cloud, while the dots are dim. */
function flyDots(from, to, share, look) {
    const isLeaving = share < 0.55;
    const cloud = isLeaving ? share / 0.55 : (1 - share) / 0.45;
    const dots = blowApart(isLeaving ? from : to, cloud, look);
    for (const dot of dots) {
        dot.opacity = 1 - 0.62 * cloud;
    }
    return dots;
}

const TURN_SPEED = 7; // radians a second

/**
 * Draws `from` turning into `to` by way of the shape `via`, centred on (x, y).
 * look: { pitch, size, burst, spin, turns }, where `turns` says that the middle shape rotates.
 */
function drawMorph(context, x, y, morph, progress, look, ink) {
    const angle = look.turns ? (performance.now() / 1000) * TURN_SPEED : 0;
    const middle = turnShape(SHAPES[morph.via], angle);
    let dots;
    if (progress < 0.5) {
        dots = flyDots(SHAPES[morph.from], middle, seg(progress, 0.02, 0.35), look);
    } else {
        // The way out swirls back, and further.
        dots = flyDots(middle, SHAPES[morph.to], seg(progress, 0.61, 0.95), { ...look, spin: look.spin * -1.6 });
    }

    for (const dot of dots) {
        dot.x += x;
        dot.y += y;
    }
    drawDots(context, dots, look.size, ink);
}
