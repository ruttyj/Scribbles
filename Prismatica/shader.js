const fragmentShader = /* glsl */ `
uniform sampler2D artworkMap;

uniform vec2 center;
uniform float radius;
uniform float clockTime;
uniform float dispersion;
uniform float radiance;
uniform vec3 impact;
uniform float age;
uniform vec2 pointer;
uniform float focus;

// Reserve most of each spectral cycle for vermilion, amber and gold.
vec3 spectrum(float phase) {
    float t = fract(phase);
    vec3 light = vec3(1., .019, .012);
    light = mix(light, vec3(1., .31, .013), smoothstep(.08, .34, t));
    light = mix(light, vec3(1., .82, .19), smoothstep(.34, .54, t));
    light = mix(light, vec3(1., .95, .62), smoothstep(.54, .63, t));
    light = mix(light, vec3(.015, .74, 1.), smoothstep(.63, .72, t));
    light = mix(light, vec3(.29, .08, .94), smoothstep(.72, .82, t));
    return mix(light, vec3(1., .019, .012), smoothstep(.82, 1., t));
}

// Fold successive translucent sheets around the rim. Their thin edges
// overlap to form bright caustics while the space between stays clear.
vec3 caustics(vec2 p, float edge, float time) {
    vec2 q = p * 2.6;
    vec3 sheets = vec3(0.);
    float spread = .19 + .48 * dispersion;
    for (int i = 0; i < 5; i++) {
        float layer = float(i);
        q = mat2(.8, .6, -.6, .8) * q;
        q += .64 * sin(q.yx * 1.7 + layer + time * vec2(.57, -.38));
        float fold = edge / spread + .32 * sin(q.x + time) + .23 * cos(q.y * 1.8 - time);
        float lace = sin(q.x * 13. + sin(q.y * 7. + time)) * cos(q.y * 9. - time);
        float distanceToFold = abs(fold + .018 * lace);
        float thin = exp(-125. * distanceToFold);
        float veil = exp(-7. * distanceToFold) * smoothstep(-.08, .02, fold);
        float hue = .29 + .095 * layer + .31 * sin(q.y + layer) - .34 * fold;
        sheets += spectrum(hue) * (.64 * thin + (.36 + .14 * lace) * veil);
    }
    return sheets;
}

// Periodic angular harmonics meet seamlessly at the polar seam.
float beam(float angle, float time) {
    float fan = .5 + .5 * sin(19. * angle + 2. * sin(7. * angle + time));
    float streak = .5 + .5 * sin(133. * angle + 3. * sin(29. * angle - time));
    float filament = .5 + .5 * sin(431. * angle + sin(17. * angle + time));
    return (.11 + 1.4 * fan * fan) * (.11 + pow(streak, 5.) + pow(filament, 14.) * .42);
}

vec3 corona(vec2 p, float edge, float energy) {
    float angle = atan(p.y, p.x);
    float time = clockTime * .29;
    float ripple = sin(13. * angle + time) * sin(5. * angle - time);
    float band = (edge - .045 * ripple) / (.08 + .25 * dispersion);
    float phase = .43 + .23 * sin(3. * angle + time) + .13 * ripple - .57 * band;
    vec3 glow = spectrum(phase) * exp(-2.6 * abs(band - .15));
    float split = dispersion * (.009 + .035 * abs(edge));
    float direction = angle + .022 * sin(time + angle * 4.);
    vec3 rays = spectrum(phase + .12) * beam(direction - split, time);
    rays += spectrum(phase - .15) * beam(direction + split, time);
    rays *= exp(-abs(edge) * (8. - radiance * 4.)) * smoothstep(-.18, .02, edge);
    return energy * (glow * 2.3 + rays * 1.35 + caustics(p, edge, time) * 2.1);
}

void main() {
    vec2 p = (gl_FragCoord.xy - center) / radius;
    float r = length(p);
    vec3 normal = vec3(p, sqrt(max(0., 1. - r*r)));
    float hover = focus * exp(-9. * dot(p - pointer, p - pointer));
    float front = length(normal - impact) - age * 1.34;
    float pulse = (exp(-115. * front * front) + .5 * exp(-28. * abs(front + .21))) * exp(-age);
    float shell = smoothstep(.21, .47, r) * (1. - smoothstep(.95, 1.05, r));

    // Keep the silhouette still even when a pulse crosses the central light.
    float figure = 1. - smoothstep(.105, .205, length(vec2(p.x, max(0., abs(p.y + .31) - .22))));
    shell *= 1. - figure;
    // Sample the artwork in its native proportions, including the long rays.
    vec2 drift = .017 * pulse * shell * (p - impact.xy);
    vec2 uv = vec2(.503, .545) + (p + drift) * vec2(.148, .2631);
    vec2 margin = min(uv, 1. - uv);
    float coverage = smoothstep(-.035, .035, min(margin.x, margin.y));
    float base = mix(.027, texture2D(artworkMap, uv, -.45).r, coverage);
    float blur = texture2D(artworkMap, uv, 2.2).r;
    base = mix(base, .58 * blur, .62 * shell);
    float glint = smoothstep(.015, .23, base - blur);
    float halo = smoothstep(.25, .75, blur);
    float strand = .24 * base + glint + .62 * halo;
    float charge = pulse * 1.9 + hover * .9;
    float light = charge * strand * (1. - figure);

    // Flicker only where the art already contains outward streaks.
    float angle = atan(p.y, p.x);
    float sweep = .5 + .5 * sin(angle * 24. + 2. * sin(angle * 7.) - clockTime * 2.);
    float rays = smoothstep(.89, 1.1, r) * coverage;
    light += rays * (sweep * sweep + pulse) * radiance * (glint + .38 * base);
    float exposure = 1. + (radiance - .65) * .64 * (1. - figure);
    vec3 color = vec3(base * exposure + (1. - base) * (1. - exp(-light)));

    if (dispersion > 0. && r > .24 && r < 2.7) {
        vec3 prism = corona(p, r - 1., radiance * radiance + hover + pulse);
        float fade = 1. - smoothstep(1.45, 2.7, r);
        float amount = dispersion * smoothstep(.24, .65, r) * (1. - figure) * fade;
        vec3 tint = spectrum(.34 + .24 * sin(angle * 3. + clockTime * .29) - .6 * (r - 1.));
        color *= mix(vec3(1.), tint, amount * .72 * (1. - smoothstep(.5, 1., base)));
        color += (1. - color) * (1. - exp(-prism * amount));
    }
    gl_FragColor = vec4(color, 1.);
}
`;

