// Adjust the finished image so glass, lightning and landscape share one tone curve.
function createTonePass(grayscale, contrast) {
    const target = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
    const material = new THREE.ShaderMaterial({
        uniforms: { colorFrame: { value: target.texture }, grayscale, contrast },
        vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }',
        fragmentShader: /* glsl */ `
            uniform sampler2D colorFrame;
            uniform float grayscale;
            uniform float contrast;

            void main() {
                vec3 color = texelFetch(colorFrame, ivec2(gl_FragCoord.xy), 0).rgb;
                // The upper half of the slider doubles the midtone slope
                // gradually, with a smooth rolloff at pure black and white.
                vec3 dark = color * color;
                vec3 bright = (1. - color) * (1. - color);
                vec3 curve = dark / (dark + bright);
                color = mix(vec3(.5), color, min(1., contrast));
                color = mix(color, curve, max(0., contrast - 1.));
                float gray = dot(color, vec3(.2126, .7152, .0722));
                gl_FragColor = vec4(mix(color, vec3(gray), grayscale), 1.);
            }
        `
    });
    return { target, screen: new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material) };
}

const fragmentShader = /* glsl */ `
uniform sampler2D silhouette;
uniform float flowTime;
uniform float fractals;
uniform vec3 palette[6];

uniform vec2 center;
uniform float radius;
uniform float clockTime;
uniform float dispersion;
uniform float radiance;
uniform vec3 impact;
uniform float age;
uniform vec2 pointer;
uniform float focus;

${noiseShader}
${realityShader}
${flareShader}

// Reserve most of each spectral cycle for vermilion, amber and gold.
vec3 spectrum(float phase) {
    float t = fract(phase);
    vec3 light = palette[0];
    light = mix(light, palette[1], smoothstep(.08, .34, t));
    light = mix(light, palette[2], smoothstep(.34, .54, t));
    light = mix(light, palette[3], smoothstep(.54, .63, t));
    light = mix(light, palette[4], smoothstep(.63, .72, t));
    light = mix(light, palette[5], smoothstep(.72, .82, t));
    return mix(light, palette[0], smoothstep(.82, 1., t));
}

// Build the folds in the glass's local frame. Only the part extending
// beyond the silhouette spreads out with distance from the sphere.
vec3 caustics(vec3 point, float edge, float time) {
    vec3 q = point * 2.6;
    vec3 sheets = vec3(0.);
    float spread = max(0., edge) / (.19 + .48 * dispersion);
    for (int i = 0; i < 5; i++) {
        float layer = float(i);
        q.xy = turn * q.xy;
        q.yz = turn * q.yz;
        q += .64 * sin(q.yzx * 1.7 + layer + time * vec3(.57, -.38, .43));
        float fold = spread + .32 * sin(q.x + time) + .23 * cos(q.y * 1.8 - time);
        float lace = sin(q.x * 13. + sin(q.y * 7. + time)) * cos(q.y * 9. - time);
        float distanceToFold = abs(fold + .018 * lace);
        float thin = exp(-125. * distanceToFold);
        float veil = exp(-7. * distanceToFold) * smoothstep(-.08, .02, fold);
        float hue = .29 + .095 * layer + .31 * sin(q.y + layer) - .34 * fold;
        sheets += spectrum(hue) * (.64 * thin + (.36 + .14 * lace) * veil);
    }
    return sheets * (.32 + .68 * smoothstep(-.48, 0., edge));
}

// Fade individual rays when they would merge into a broad bar or
// become narrower than a pixel as the surface turns away.
float streak(vec3 axis, vec3 tangent, vec3 frequency, float phase, float sharpness) {
    float speed = abs(dot(tangent, frequency));
    float line = .5 + .5 * sin(dot(axis, frequency) + phase);
    float detail = smoothstep(8., 50., speed) * (1. - smoothstep(.68, 2.5, speed / radius));
    return mix(.085, pow(line, sharpness), detail);
}

float beam(vec3 axis, vec3 tangent, float time) {
    float fan = .5 + .5 * sin(dot(axis, vec3(14., -12., 9.)) + 2. * sin(7. * axis.z + time));
    float shaft = streak(axis, tangent, vec3(77., 107., -84.), 3. * sin(29. * axis.x - time), 6.);
    float filament = streak(axis, tangent, vec3(-197., 159., 125.), sin(17. * axis.y + time), 11.);
    return (.13 + 1.16 * fan * fan) * (.075 + shaft + filament * .49);
}

vec3 corona(vec3 point, vec3 tangent, float edge, float energy, out vec3 tint) {
    // Inside the disk each ray meets the front hemisphere. Outside it,
    // the nearest point on the limb supplies the outgoing spectrum.
    vec3 n = point / max(1., 1. + edge);
    float time = flowTime * .58;
    float wave = sin(dot(n, vec3(.48, 4.2, 2.85)) + time + .8 * sin(4. * n.x + 3. * n.z - time));
    float ripple = sin(dot(n, vec3(12., -5., 7.)) + time) * sin(dot(n, vec3(3., 5., -6.)) - time);
    tint = spectrum(.34 + .24 * wave + .1 * ripple - .6 * max(0., edge));
    float band = (edge - .045 * ripple) / (.08 + .25 * dispersion);
    float phase = .43 + .28 * wave + .13 * ripple - .57 * band;
    vec3 glow = spectrum(phase) * exp(-2.6 * abs(band - .15));
    float split = dispersion * (.009 + .035 * abs(edge));
    vec3 direction = n + .022 * wave * tangent;
    vec3 rays = spectrum(phase + .12) * beam(direction - split * tangent, tangent, time);
    rays += spectrum(phase - .15) * beam(direction + split * tangent, tangent, time);
    rays *= exp(-abs(edge) * (8. - radiance * 4.)) * smoothstep(-.18, .02, edge);
    return energy * (glow * 2.13 + rays * 1.23 + caustics(point, edge, time) * 1.98);
}

// Random angular sectors give each ray its own length and phase. The
// distance to the line is measured in pixels to keep highlights pin-sharp.
float rays(float angle, float r, float count, float offset, float time) {
    float cell = (angle / 6.283185 + .5) * count + offset;
    vec2 key = vec2(mod(floor(cell), count), count);
    float seed = hash(key);
    float axis = .18 + .64 * hash(key + 18.);
    float pixels = abs(fract(cell) - axis) * r * radius * 6.283185 / count;
    float width = max(.46, radius * .0024);
    float line = exp(-pixels / width) + .08 * exp(-pixels / (width * 4.));
    float flicker = .66 + .34 * sin(71. * seed + time * (1. + seed));
    float outside = exp(-max(0., r - 1.) * (1.1 + 11. * (1. - seed)));
    float inside = 1. - smoothstep(.13 + .38 * seed, .44 + .48 * seed, r);
    float strength = .34 * inside + .46 * smoothstep(.82, 1., r) * outside;
    return line * flicker * strength * seed * seed;
}

float lightField(vec2 p, float r, float angle, float time) {
    float beams = rays(angle, r, 86., 0., time) + rays(angle, r, 147., .3, time);
    beams += .62 * rays(angle, r, 351., .7, time);
    float white = exp(-9.7 * r) * 1.32 + exp(-2.7 * r) * .7;
    float rings = abs(fract((r - .031 + .004 * sin(8. * angle + time)) * 8.6) - .5);
    float broken = .56 + .44 * sin(angle * 5. + r * 12. + time);
    white += exp(-rings * 23.) * broken * (1. - smoothstep(.17, .54, r)) * .56;
    float horizon = exp(-44. * abs(p.y + .475) - 3.7 * abs(p.x));
    float ground = exp(-length(vec2(p.x * 3.7, (p.y + .47) * 12.)));
    float cloud = mist(p * vec2(5., 11.) + time * .052);
    white += (.48 + cloud) * ground * .57 + .19 * horizon;
    white += .44 * cloud * smoothstep(.12, .71, -p.y) * exp(-2.2 * abs(p.x));

    float edge = abs(r - 1.);
    float cluster = noise2(p / max(.001, r) * 11. + .42 * time);
    float rim = .19 * exp(-edge * 154.) + .38 * exp(-edge * 28.);
    white += rim * (.12 + 1.64 * cluster * cluster);
    white += (.28 + 1.8 * cluster) * beams;
    // Localized impact points cast narrow fans through the shell.
    float sector = angle * 5.092958;
    float seed = hash(vec2(floor(sector), 21.));
    float crossRay = abs(fract(sector) - .19 - .62 * seed) * .19635;
    float distanceToSpark = length(vec2(crossRay, edge + .017 * sin(73. * seed + time)));
    float flare = exp(-43. * distanceToSpark) + .19 * exp(-13. * distanceToSpark);
    flare += exp(-crossRay * 430. - edge * (r < 1. ? 19. : 4.));
    white += flare * (.54 + .46 * sin(56. * seed + time * 1.7));
    return white;
}

float glass(vec3 point, float time) {
    vec3 q = point * 9.;
    q += .75 * sin(q.zxy + time) + .18 * sin(q.yzx * 3. - 2. * time);
    float layer = sin(q.x) + cos(q.y) + sin(q.z);
    float vein = exp(-abs(layer) * 24.);
    float glow = exp(-abs(layer) * 3.4);
    return .28 * vein + .085 * glow;
}

float figureMask(vec2 p) {
    vec2 uv = vec2((p.x - .012) / .253 + .5, (p.y + .487) / .506);
    return texture2D(silhouette, clamp(uv, .0, 1.)).a;
}

void main() {
    vec2 p = (gl_FragCoord.xy - center) / radius;
    float r = length(p);
    vec3 normal = vec3(p, sqrt(max(0., 1. - r*r)));
    vec3 local = orientation * normal;
    float hover = focus * exp(-9. * dot(p - pointer, p - pointer));
    float front = length(normal - impact) - age * 1.34;
    float pulse = (exp(-115. * front * front) + .5 * exp(-28. * abs(front + .21))) * exp(-age);
    float shell = smoothstep(.24, .58, r) * (1. - smoothstep(.99, 1.016, r));
    float figure = figureMask(p);
    float time = clockTime * .98;
    float power = .45 + .85 * radiance;
    vec2 source = p + vec2(-.009, .023) * (1. - smoothstep(.35, .91, r));
    float field = lightField(source, length(source), atan(source.y, source.x), time);
    float stars = dust(p * 8., .031, time) + .34 * dust(p * 32., .075, time);
    float white = field * power + stars * (.53 + shell);
    white += .028 + .31 * (pulse + hover) * exp(-abs(r - 1.));
    vec3 color = vec3(white);

    if (r < 1.03) {
        float fog = mist(local.xy * 4. + local.z * 2. + flowTime * .15);
        float flakes = dust(local.xy * 76., .15, time);
        float cracks = glass(local, flowTime) + .56 * glass(local * 2.7, -flowTime);
        vec3 lace = filigree(local + .045 * sin(local.yzx * 5. + flowTime), flowTime);
        float charge = .85 + pulse + hover;
        vec3 fibers = mix(vec3(dot(lace, vec3(.333))), lace, dispersion);
        color += shell * power * (.035 + .18 * fog + .65 * flakes + charge * (cracks + fibers * 1.31));
    }

    if (dispersion > 0. && r > .24 && r < 2.7) {
        vec3 tangent = orientation * vec3(-p.y, p.x, 0.) / r;
        vec3 tint;
        vec3 prism = corona(local, tangent, r - 1., radiance * radiance + hover + pulse, tint);
        float fade = 1. - smoothstep(1.45, 2.7, r);
        float amount = dispersion * smoothstep(.24, .65, r) * fade;
        if (solarFlare) {
            amount *= .72;
        }
        color *= mix(vec3(1.), tint, amount * .72 * (1. - smoothstep(.5, 1., white)));
        color += (1. - color) * (1. - exp(-prism * amount));
    }
    vec3 world = warp > 0. ? reality(p, r, hover) : panorama(p);
    float reveal = smoothstep(.18, .58, r);
    float transmission = mix(.36, .92, smoothstep(.73, 1.44, r));
    vec2 screen = gl_FragCoord.xy / viewport;
    float shade = smoothstep(0., .26, min(screen.y, 1. - screen.y));
    world *= mix(.44, 1., shade);
    color += max(vec3(0.), 1. - color) * world * transmission * reveal;
    if (solarFlare && flarePower > 0.) {
        vec3 light = solarLight(p, r, local);
        color += max(vec3(0.), 1. - color) * (1. - exp(-light));
    }

    // Fill the backlit silhouette last so the core never washes out its profile.
    float floorLight = smoothstep(.26, .49, -p.y);
    float silhouetteTone = .25 + .21 * exp(-12. * r) + .33 * floorLight;
    silhouetteTone += .095 * sin(121. * p.x + 11. * p.y) * smoothstep(.19, .43, -p.y);
    color = mix(color, vec3(silhouetteTone), figure * (1. - .46 * floorLight));
    gl_FragColor = vec4(color, 1.);
}
`;

