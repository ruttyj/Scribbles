// The landscape, opening and inner shell have independent coordinates so
// the two worlds move past one another when the lens bends or turns.
const realityShader = /* glsl */ `
uniform vec2 viewport;
uniform vec2 rippleOrigin;
uniform mat3 orientation;
uniform sampler2D backgroundMap;
uniform sampler2D styleMap;
uniform float skyStyle;
uniform bool fractalSky;
uniform bool solarFlare;
uniform bool voidScene;
uniform float warp;

vec3 landscape(vec2 uv, vec2 size, vec2 p) {
    vec3 clean = texture2D(backgroundMap, uv).rgb;
    if (warp <= 0.) {
        return clean;
    }

    // Sample both sides of each local edge. Fine luminous contours inherit
    // the actual skyline, architecture and reflections of the selected scene.
    vec2 pixel = 1.6 / size;
    vec3 left = texture2D(backgroundMap, uv - vec2(pixel.x, 0.)).rgb;
    vec3 right = texture2D(backgroundMap, uv + vec2(pixel.x, 0.)).rgb;
    vec3 up = texture2D(backgroundMap, uv + vec2(0., pixel.y)).rgb;
    vec3 down = texture2D(backgroundMap, uv - vec2(0., pixel.y)).rgb;
    vec3 soft = .25 * (left + right + up + down);
    float outline = length(abs(right - left) + abs(up - down));
    float brightness = dot(soft, vec3(.25, .6, .15));
    float silk = sin(48. * brightness + 3. * p.y + clockTime * .26);
    vec3 tint = mix(vec3(.14, .68, 1.), vec3(1., .6, .25), smoothstep(.15, .6, brightness));
    vec3 painted = soft * (1. + .115 * silk) + tint * .58 * min(outline, .8);
    return mix(clean, painted, warp);
}

vec3 panorama(vec2 p) {
    if (voidScene) {
        return vec3(0.);
    }
    if (solarFlare) {
        vec2 frame = max(vec2(4.8, 5.7), viewport * vec2(1.06, 1.18) / radius);
        vec2 drift = (orientation[2].xy + .16 * pointer * focus) * .012;
        vec4 gas = texture2D(backgroundMap, .5 + p / frame + drift);
        float glint = .5 + .5 * cos(5. * p.x - 2. * p.y + clockTime * .61);
        return gas.rgb * (.94 + gas.a * glint * .7);
    }
    vec2 size = vec2(textureSize(backgroundMap, 0));
    float scale = max(viewport.x / size.x, viewport.y / size.y);
    vec2 crop = viewport / (size * scale);
    vec2 uv = .5 + (center + p * radius - .5 * viewport) / (size * scale);
    // Favor the sky in portrait artwork, keeping the sun above the sphere.
    uv.y += (1. - crop.y) * .29;
    if (fractalSky || skyStyle <= 0.) {
        return landscape(uv, size, p);
    }

    // Keep the photo and its painted contours aligned at every blend level.
    vec2 field = uv * size / size.y;
    float t = clockTime * .17;
    vec2 wind = vec2(noise2(field * 14. + t), noise2(field * 19. - t)) - .5;
    vec2 eddy = vec2(noise2(field * 49. + wind * 3.), noise2(field * 44. - wind * 3.)) - .5;
    uv += skyStyle * (.017 * wind + .006 * eddy) * size.y / size;
    vec4 sky = texture2D(styleMap, uv);
    float shimmer = .5 + .5 * sin(18. * field.x + 7. * field.y + 12. * wind.y - clockTime);
    vec3 painted = sky.rgb + sky.a * (.09 + .34 * shimmer) * (sky.rgb + .18);
    return mix(landscape(uv, size, p), painted, skyStyle);
}

// Small circles around the six opposing vertex pairs of an icosahedron.
// Distances on the same shell produce interlocking arcs as it turns.
vec2 tracery(vec3 point) {
    const float a = .525731;
    const float b = .850651;
    vec3 forward = abs(a * point + b * point.yzx);
    vec3 backward = abs(a * point - b * point.yzx);
    vec3 d = min(abs(forward - .54), abs(backward - .54));
    float thread = min(d.x, min(d.y, d.z));
    float crossing = min(max(d.x, d.y), min(max(d.y, d.z), max(d.z, d.x)));
    return vec2(exp(-420. * thread), exp(-74. * crossing));
}

// The common volume is inside both spheres. Its boundary follows the
// greater signed distance, with an extra glint where both surfaces meet.
vec2 lensSection(vec3 point, vec3 offset, float size) {
    float first = length(point - offset) - size;
    float second = length(point + offset) - size;
    return vec2(abs(max(first, second)), max(abs(first), abs(second)));
}

// Mirror the cell and invert it at successively smaller scales. This cuts
// the shell itself with the same type of lens as the surrounding fractal.
vec3 filigree(vec3 point, float time) {
    vec3 q = point * 1.42;
    float magnification = 1.;
    vec3 light = vec3(0.);
    for (int i = 0; i < 7; i++) {
        float layer = float(i);
        q = abs(mod(q + 1., 2.) - 1.);
        float zoom = clamp(1.78 / max(.05, dot(q, q)), 1.15, 7.);
        vec3 cell = q - .5;
        vec2 cut = lensSection(cell, vec3(.31, .07, .08), .564);
        cut = min(cut, lensSection(cell.yzx, vec3(.26, .04, .09), .46));
        float width = .005 + .6 * magnification / radius;
        float detail = smoothstep(layer - 1., layer + 1., 7. * fractals);
        float fade = detail * min(1., .043 / width) / (1. + .14 * layer);
        float glint = .6 + .4 * cos(9. * q.z - time * 2. + layer);
        vec3 tint = mix(vec3(.2, .83, 1.), vec3(1., .49, .21), .5 + .5 * cos(layer * 2. + q.x));
        float line = exp(-cut.x / width) + .21 * exp(-13. * cut.x);
        light += fade * glint * (tint * line + 1.2 * exp(-cut.y / (2. * width)));
        q = q.yzx * zoom;
        magnification *= zoom;
    }
    return light * fractals;
}

vec3 innerWorld(vec2 p, float time) {
    vec3 ray = normalize(vec3(p, 1.6));
    vec3 shell = orientation * ray;
    vec2 lines = tracery(shell);
    float flicker = .65 + .35 * sin(7. * shell.y + 12. * shell.x + time * 4.);
    vec3 gold = vec3(1., .79, .46);
    vec3 ice = vec3(.49, .89, 1.);
    float cloud = mist(shell.xy * 5. + .12 * time);
    vec3 gas = mix(vec3(.022, .004, .084), vec3(.04, .3, .46), cloud * cloud);
    gas += vec3(.41, .08, .26) * smoothstep(.52, .78, cloud);
    float stars = dust(p * 19., .084, time) + .38 * dust(p * 54., .13, time);
    vec3 lace = filigree(shell + .052 * sin(shell.zxy * 4. + time), time);
    return gas + lace + stars + flicker * (ice * lines.x * .6 + gold * lines.y);
}

vec3 reality(vec2 p, float r, float hover) {
    // Unlike the current on the sphere, a shockwave can start in the landscape.
    vec2 delta = p - rippleOrigin;
    float front = length(delta) - 1.68 * age;
    float wave = exp(-15. * front * front - .78 * age);
    float ripple = wave * sin(14. * front);
    float time = clockTime * .22;
    vec2 direction = p / max(.001, r);
    vec2 tangent = vec2(-direction.y, direction.x);
    float reach = 1. - smoothstep(1., 2.95, r);
    vec2 fold = sin(p.yx * vec2(3., 4.) + vec2(time, -time));
    fold += .44 * sin(6. * p + fold * 2. + time);
    fold += .13 * sin(14. * p.yx + fold * 4. - time * 2.);
    float edge = r - 1. - .14 * fold.x - .095 * fold.y;
    float lens = exp(-1.32 * abs(edge));

    // Move the landscape along the ray and bend it tangentially near the lip.
    float bend = .72 * lens;
    vec2 shift = -direction * bend + tangent * (.16 * fold.y * reach + .1 * lens);
    shift += (p - pointer) * hover * .85;
    shift += .32 * ripple * delta / max(.01, length(delta));
    vec2 curls = vec2(noise2(5. * p + fold + time), noise2(10. * p - fold - time));
    shift += .048 * (curls - .5) + .023 * sin(8. * p.yx + fold * 4. + time);
    vec3 scene = panorama(p + warp * shift);

    // Pulses travel beyond the surface. Open a second, thinner fold just
    // beyond the main aperture and let the pointer part it anywhere.
    float opening = .77 * warp - edge + .19 * sin(p.x * 3. + time) * fold.y;
    opening += warp * (.75 * wave + 1.15 * hover);
    float seam = abs(opening + .235 + .075 * fold.y);
    float reveal = smoothstep(-.115, .09, opening) + .62 * exp(-21. * seam);
    float local = warp * (hover + .96 * wave);
    float mask = clamp(warp * 1.33 * reveal + local, 0., 1.);
    vec2 refracted = p + warp * (.115 * fold + .26 * tangent * ripple);
    vec3 beyond = innerWorld(refracted, time);
    if (fractalSky) {
        scene += beyond * .68 * smoothstep(-.3, .4, .36 - p.y);
    } else if (!voidScene) {
        scene += beyond * (.49 * skyStyle) * smoothstep(-.3, .4, .36 - p.y);
    }
    vec3 rim = mix(vec3(.31, .88, 1.), vec3(1., .76, .34), .5 + .5 * sin(p.y * 4. + time));
    float thread = exp(-115. * abs(opening)) + .52 * exp(-134. * seam);
    float aura = .21 * exp(-14. * abs(opening));
    return mix(scene, beyond, mask) + warp * rim * (.42 * thread + .62 * aura);
}
`;
