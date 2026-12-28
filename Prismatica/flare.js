// The long-exposure gas and fine pigment are rendered once. The alpha
// channel marks the ridges that catch light as the sphere moves.
const solarSkyShader = /* glsl */ `
${noiseShader}
varying vec2 coord;

float pool(vec2 p, vec2 size) {
    p /= size;
    return exp(-dot(p, p));
}

void main() {
    vec2 p = (coord - .5) * vec2(3.56, 2.);
    vec2 q = p * 2.9;
    vec2 drift = vec2(mist(q - 9.), mist(q + 4.)) - .5;
    vec2 curl = vec2(mist(q + 3.6 * drift), mist(q.yx - 2.4 * drift)) - .5;
    vec2 smoke = p + .24 * drift + .15 * curl;
    float billows = mist(smoke * 7. + curl);
    float detail = mist(smoke * 24. + drift * 1.7);
    float dusting = mist(smoke * 86. + billows * 2.);
    float density = .54 * billows + .29 * detail + .17 * dusting;
    float seam = abs(density - .52 + .12 * curl.y);
    float veins = exp(-87. * seam) + .32 * exp(-31. * seam);
    float flecks = smoothstep(.58, .81, dusting + .32 * (detail - .49));
    float body = smoothstep(.24, .77, density + .1 * drift.y);

    // A bank of ember-colored gas at upper left and a torn diagonal
    // filament at right. Give the hottest parts a pale yellow core.
    float sunset = pool(smoke - vec2(-.68, .49), vec2(.58, .43));
    vec2 slant = vec2(smoke.x - smoke.y, smoke.x + smoke.y);
    float flame = pool(slant - vec2(.37, 1.04), vec2(.43, .83));
    float ember = pool(smoke - vec2(.87, .175), vec2(.48, .34));
    float heat = (.91 * sunset + .56 * flame + .51 * ember) * (.54 + .67 * body);
    vec3 color = vec3(.014, .009, .031);
    color += vec3(.74, .115, .027) * heat;
    color += vec3(.45, .5, .13) * smoothstep(.27, .98, heat);
    color += vec3(.15, .21, .13) * sunset * (1. - .54 * body);
    color += vec3(.27, .04, .007) * ember * (1. - body);
    color += vec3(.43, .17, .071) * (flame + ember) * (veins * .54 + flecks * .35);

    // Turquoise filaments and suspended dust in the dark lower half.
    float ocean = pool(slant - vec2(1.32, .54), vec2(.56, .68));
    float mistBlue = pool(smoke - vec2(.12, -.42), vec2(.93, .42));
    float ice = ocean * (.21 + .77 * body + .55 * flecks + .4 * veins);
    color += vec3(.014, .51, .47) * ice;
    color += vec3(.075, .16, .36) * mistBlue * (.27 + body + flecks);
    color += vec3(.17, .15, .34) * pool(smoke + vec2(.85, .02), vec2(.46, .36)) * (.37 + body);

    // Long, striated folds lead back to the horizon.
    float river = smoke.x + .69 + .41 * smoke.y + .14 * sin(6. * smoke.y);
    float bank = exp(-abs(river) * 8.) * smoothstep(.12, .4, -p.y);
    float grain = mist(vec2(43. * river, p.y * 4.) + curl);
    color += vec3(.97, .38, .085) * bank * (grain + .52 * veins + flecks);
    color *= .76 + .41 * detail + .075 * (hash(gl_FragCoord.xy) - .5);
    color += vec3(.75, .85, 1.) * dust(p * 56., .07, 0.) * (.24 + .6 * ice);
    color *= 1. - .9 * smoothstep(.59, 1.19, length(p * vec2(.67, 1.)));
    gl_FragColor = vec4(color, (.16 * veins + flecks) * (heat + ice + bank));
}
`;

// Lens reflections live on the optical axis. The spectrum and their
// intensity follow the rotating sphere, even when the camera is still.
const flareShader = /* glsl */ `
uniform float flarePower;
uniform float hueOffset;

vec3 diffraction(float phase) {
    vec3 bands = abs(fract(phase + hueOffset + vec3(0., .66667, .33333)) * 6. - 3.);
    vec3 hue = smoothstep(vec3(0.), vec3(1.), bands - 1.);
    return mix(vec3(1.), .095 + .905 * hue, dispersion);
}

vec3 ghost(vec2 p, float width, float hue) {
    float span = p.x / width;
    float line = abs(p.y) / max(.003, 1. / radius);
    float flare = exp(-span * span);
    float blur = exp(-2.8 * span * span);
    vec3 streak = diffraction(hue + .44 * span);
    vec3 light = streak * (1.9 * flare * exp(-.8 * line) + .53 * blur * exp(-.21 * line));
    float d = length(p / width);
    light += (.43 + streak) * (.76 * exp(-6. * d) + 2.9 * exp(-32. * d));
    light += vec3(.84, .92, 1.) * exp(-38. * abs(span) - 6. * abs(p.y) / width);
    return light;
}

vec3 lensFlare(vec2 p, float t, float tilt) {
    // Use the visible frame for the lateral ghosts so both stay on screen
    // even in portrait. Keep the core and diffraction widths in sphere units.
    float span = viewport.x * .5 / radius;
    float x = p.x / span;
    float move = .043 * sin(.37 * t) + .061 * tilt + .046 * focus * pointer.x / span;
    vec2 lens = vec2(x, p.y - .024);
    vec3 glints = ghost(lens - vec2(.745 + move, 0.), .137, .56);
    glints += .78 * ghost(lens + vec2(.546 + .65 * move, 0.), .167, .18);
    glints += .28 * ghost(lens - vec2(.926 - .26 * move, 0.), .042, .025);
    glints += .32 * ghost(lens + vec2(.83 - .33 * move, 0.), .048, .62);
    float y = abs(lens.y);
    float horizontal = exp(-y * min(radius, 172.)) + .22 * exp(-y * 34.);
    float core = exp(-3.9 * length(lens * vec2(3., 2.)));
    vec3 light = mix(diffraction(.76 + .92 * x), vec3(1.), .64 * core);
    light *= horizontal * (.9 * exp(-2.5 * abs(x)) + .15 + core);
    vec2 star = vec2((lens.x - .745 - move) * span, lens.y);
    float spot = length(star);
    vec3 aqua = diffraction(.55);
    glints += aqua * (.36 * exp(-3.5 * spot) + 1.7 * exp(-13. * spot));
    glints += vec3(1.) * exp(-79. * abs(star.x) - 8. * abs(star.y));
    return light + 1.46 * glints;
}

// A veil of refracted light fans out from the upper and lower limbs.
vec3 lightShaft(vec2 p, float t, float tilt) {
    float h = abs(p.y);
    float side = sign(p.y);
    float w = .115 + .093 * h;
    float x = (p.x - .079 * sin(p.y * 1.93 + t * .34) - .17 * tilt) / w;
    float noise = noise2(vec2(x * 3.5, p.y * 1.45 - t * .45));
    float fold = x + .21 * sin(3. * p.y + t * .6) + .08 * noise;
    float second = x - .59 * sin(p.y * 1.8 + .45 * t) + .62 * side;
    float narrow = exp(-24. * abs(fold - .31)) + .58 * exp(-22. * abs(second));
    float stripe = exp(-3.8 * fold * fold) * (.27 + .77 * noise);
    float haze = exp(-.85 * x * x);
    float filaments = noise2(vec2(x * 52., p.y * 1.2 - t * .54));
    vec3 band = diffraction(.34 + .62 * fold + .22 * sin(t * .45 + p.y * 3.));
    vec3 light = (band + .18) * (stripe + .14 * haze) * (.61 + .7 * filaments);
    light += (diffraction(.74 + .43 * fold) + .36) * narrow;
    light += (diffraction(.14 - .38 * second) + .15) * exp(-5.2 * abs(second)) * (.63 + noise);
    return light * smoothstep(.66, 1.25, h) * exp(-.54 * max(0., h - 1.1)) * (.87 + .13 * side);
}

// A small fan of neighboring rays cuts across each side of the lens.
// Light separates into colors perpendicular to the length of each ray.
vec3 lightFan(vec2 p, vec2 axis, float t) {
    vec2 q = vec2(dot(p, axis), dot(p, vec2(-axis.y, axis.x)));
    if (q.x < 1. || abs(q.y) > .96) {
        return vec3(0.);
    }
    vec3 light = vec3(0.);
    for (int i = 0; i < 4; i++) {
        float k = float(i);
        float spread = .17 * sin(4. * k + .39 * t) - .05;
        float across = q.y - q.x * spread;
        float along = q.x - 1.73 - .53 * sin(k * 1.83 + .56 * t);
        float glint = exp(-abs(across) * 51. - 8. * abs(along));
        float split = exp(-abs(across) * (9. + 2. * k) - 4.7 * abs(along));
        float splinters = .67 + .33 * sin(68. * across + 6. * along + k);
        vec3 color = diffraction(.49 + 4.1 * across + .59 * along + .31 * k);
        light += (1.65 * glint + color * split * 1.68) * splinters;
    }
    return light * smoothstep(1., 1.36, q.x) * (1. - smoothstep(.68, .96, abs(q.y)));
}

vec3 solarLight(vec2 p, float r, vec3 local) {
    float t = flowTime;
    float tilt = orientation[2].x;
    float flash = exp(-2.35 * age) + .48 * exp(-17. * pow(abs(r - 1.68 * age), 2.) - age);
    vec3 lens = lensFlare(p, t, tilt);
    lens += lightFan(p, vec2(-.91, .415), t + tilt);
    lens += .8 * lightFan(p, vec2(.69, .724), t + 3.1 - tilt);
    vec3 beam = lightShaft(p, t, tilt);
    float arc = dot(local, vec3(3., -2.4, 4.)) - t;
    float rim = abs(r - 1.009);
    float fire = 1.55 * exp(-rim * min(radius, 136.)) + .65 * exp(-rim * 21.);
    fire *= .93 + .39 * sin(arc) + .23 * cos(3. * arc + t);
    float ring = abs(r - 1.21 - .036 * sin(arc));
    fire += (.18 + .18 * cos(arc + .5)) * exp(-ring * min(radius, 110.));
    vec3 gold = mix(vec3(1.), mix(palette[1], palette[2], .44), dispersion);
    float intensity = flarePower * (.25 + radiance) * (1. + flash + .08 * sin(t * 3.));
    return (lens + beam * 1.28 + gold * fire) * intensity;
}
`;

// Particles circulate in two loose helices. Each strand has a different
// depth, so defocus and parallax separate the near sparks from the fine dust.
const sparkVertex = /* glsl */ `
uniform vec2 center;
uniform vec2 viewport;
uniform float radius;
uniform float flowTime;
uniform float clockTime;
uniform float age;
uniform float radiance;
uniform float flarePower;
uniform vec2 rippleOrigin;
uniform mat3 orientation;
uniform vec2 pointer;
uniform float focus;
uniform float dispersion;
uniform vec3 palette[6];
uniform float hueOffset;

varying vec3 energy;
varying float blur;

void main() {
    float seed = position.z;
    float lane = position.y;
    float t = flowTime;
    #ifdef STRAND
        float u = position.x;
    #else
        float u = fract(position.x + t * (.029 + .013 * seed));
    #endif
    float angle = lane * 6.283185 + u * 4.6 + t * .34;
    float z = sin(angle) * (.17 + .48 * seed);
    float span = .5 * viewport.x / radius;
    float drift = .05 * sin(23. * u + lane * 5. + t);
    float a = cos(angle) * (.065 + .28 * pow(seed, 3.));
    vec2 pos;
    vec3 tint;
    if (lane < 1.) {
        float x = -.99 + .97 * u;
        float y = -1.95 + .74 * sin(4.76 * u - .32) + .69 * u;
        pos = vec2(x * span + a, y + a + drift + .14 * sin(10. * u + .4 * t));
        tint = mix(palette[1], palette[2], .08 + .64 * seed);
    } else {
        float x = .37 + .56 * u + .083 * sin(u * 6.5 + .7 * t);
        float y = -2.37 + 3.35 * u - .23 * cos(8. * u + .3 * t);
        pos = vec2(x * span + a + drift, y - a + .32 * cos(angle * 1.56));
        vec3 aqua = abs(fract(.455 + hueOffset + vec3(0., .66667, .33333)) * 6. - 3.);
        tint = mix(clamp(aqua - 1., 0., 1.), palette[4], .5 + .5 * sin(17. * u + 5. * lane));
        tint += .12 * smoothstep(.65, 1., seed);
    }
    // Close particles cross the focus plane more quickly. The impulse
    // travels out from the point the viewer touched, including off-axis taps.
    vec2 offset = pos - rippleOrigin;
    float d = max(length(offset), .001);
    float wave = d - age * 1.68;
    float pressure = exp(-7. * wave * wave - .55 * age);
    pos += pressure * offset * .23 / d;
    pos += z * (.37 * orientation[2].xy + .063 * pointer * focus);
    pos *= 5. / (5. - z);
    pos += .016 * sin(vec2(42., 27.) * seed + 7. * angle + t);
    float envelope = smoothstep(.0, .13, u) * smoothstep(.0, .12, 1. - u);
    envelope *= smoothstep(1.04, 1.38, length(pos));
    float sparkle = .65 + .35 * sin(clockTime * (1. + 2. * seed) + lane * 92.);
    blur = smoothstep(.27, .65, z);
    float grain = .004 + .016 * pow(seed, 4.);
    float size = max(1.65, radius * (grain * 2.7 + .19 * blur * blur));
    float power = (.2 + .63 * seed) * (1. - .87 * blur) * min(1., .23 * span);
    #ifdef STRAND
        power = .21 * (.51 + .49 * sin(u * 16. - t + 8. * lane));
    #endif
    energy = mix(vec3(1.), tint, dispersion) * power * envelope * sparkle;
    energy *= (.34 + radiance) * flarePower * (1. + 1.6 * pressure);
    gl_Position = vec4(2. * (center + pos * radius) / viewport - 1., 0., 1.);
    gl_PointSize = size;
}
`;

const sparkFragment = /* glsl */ `
varying vec3 energy;
varying float blur;
void main() {
    vec2 p = 2. * gl_PointCoord - 1.;
    float d = dot(p, p);
    float spark = 1.7 * exp(-13. * d) + .18 * exp(-3.8 * d);
    float disc = 1. - smoothstep(.29, .91, d);
    float glow = mix(spark, disc, blur);
    gl_FragColor = vec4(energy * glow, 1.);
}
`;

function createFlareParticles(uniforms) {
    const count = 7200;
    const seeds = new Float32Array(count * 3);
    const random = THREE.MathUtils.seededRandom;
    random(540);
    for (let i = 0; i < count; i++) {
        seeds[i * 3] = random();
        seeds[i * 3 + 1] = 2 * random();
        seeds[i * 3 + 2] = random();
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
    const settings = {
        uniforms, vertexShader: sparkVertex,
        transparent: true, blending: THREE.AdditiveBlending,
        depthWrite: false, depthTest: false
    };
    const material = new THREE.ShaderMaterial({ ...settings, fragmentShader: sparkFragment });
    const sparks = new THREE.Points(geometry, material);
    sparks.frustumCulled = false;

    // Thread the same paths continuously with a few hairline filaments.
    const points = [];
    const indices = [];
    for (let i = 0; i < 40; i++) {
        const lane = i / 20;
        const depth = .5 + .38 * Math.sin(i * .63);
        for (let j = 0; j <= 180; j++) {
            const index = points.length / 3;
            points.push(j / 180, lane, depth);
            if (j > 0) {
                indices.push(index - 1, index);
            }
        }
    }
    const paths = new THREE.BufferGeometry();
    paths.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    paths.setIndex(indices);
    const threads = new THREE.LineSegments(paths, new THREE.ShaderMaterial({
        ...settings,
        defines: { STRAND: 1 },
        fragmentShader: 'varying vec3 energy; void main() { gl_FragColor = vec4(energy, 1.); }'
    }));
    threads.frustumCulled = false;
    const stream = new THREE.Group();
    stream.renderOrder = 10;
    stream.add(threads, sparks);
    return stream;
}
