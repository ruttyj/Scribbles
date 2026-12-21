// The same wind and clouds as Fractal sky, steered by the photograph.
// The RGB channels carry the painted scene. Alpha stores the highlights
// that shimmer independently of the camera and the warp amount.
const photoShader = /* glsl */ `
${cloudShader}
uniform sampler2D photo;

float luma(vec3 color) {
    return dot(color, vec3(.26, .62, .12));
}

void main() {
    vec2 size = vec2(textureSize(photo, 0));
    vec2 p = (coord - .5) * size * (1.8 / size.y);
    vec3 broad = textureLod(photo, coord, 5.).rgb;
    vec3 local = textureLod(photo, coord, 2.8).rgb;
    vec3 source = textureLod(photo, coord, .55).rgb;
    float level = luma(local);
    float light = luma(source);
    float warmth = smoothstep(-.085, .18, broad.r - broad.b + .2 * (local.r - local.b));

    // Bend the cloud field along ridges, light reflected in water and
    // building silhouettes. Retain sharp details in high-contrast areas.
    vec2 slope = vec2(dFdx(level), dFdy(level));
    vec2 wind = vec2(slope.y, -slope.x) / (.026 + length(slope));
    vec2 field = p * vec2(2.8, 4.3) + vec2(1.4, -.7) * luma(broad);
    float wisps = clouds(field + .48 * wind);
    float vapor = clouds(p * 7. + 3. * wisps + .56 * level);
    float shadow = clouds(p * vec2(1.8, 12.) + .67 * luma(broad));
    float bank = smoothstep(.34, .76, wisps + .46 * (vapor - .48) + .34 * (level - luma(broad)));
    float surface = mix(level, light, .32) + .25 * (wisps - .5) + .1 * (vapor - .5);
    float ribbon = abs(fract(surface * 7. + .5) - .5);
    float seam = exp(-18. * ribbon) * (1. - smoothstep(.03, .26, 7. * fwidth(level)));
    float lining = exp(-39. * abs(.38 - bank + .42 * (vapor - .5)));
    float crest = smoothstep(.025, .19, light - level);
    float edge = smoothstep(.006, .05, length(slope));

    // Indigo and violet collect in shadows. The source's warm and cool
    // highlights illuminate the surrounding vapor in gold and glacial blue.
    vec3 night = mix(vec3(.012, .009, .063), vec3(.19, .023, .35), bank);
    night += vec3(.0, .24, .31) * smoothstep(.42, .84, shadow + .21 * bank);
    vec3 flame = mix(vec3(.08, .66, .99), vec3(1., .29, .053), warmth);
    vec3 glint = mix(vec3(.58, .89, 1.), vec3(1., .75, .28), warmth);
    vec3 pigment = mix(local, source, .64);
    float exposure = smoothstep(.02, .54, level + .15 * (wisps - .48));
    vec3 color = night * (1. - .72 * exposure);
    color += pigment * (.79 + .51 * exposure + .14 * sin(83. * wisps));
    color += flame * exposure * (.12 + .62 * bank);
    color += glint * (max(.0, luma(broad) - .32) * 1.42 + .45 * crest);
    color *= 1. - .52 * smoothstep(.5, .74, shadow + .14 * (vapor - .5));
    float gleam = .21 * seam + .42 * lining + .26 * edge;
    color += glint * gleam * (.28 + exposure + .42 * bank);
    float stars = dust(p * 44., .062, 0.) + .54 * dust(p * 160., .13, 0.);
    stars *= (1. - exposure) * (.58 + bank);
    color += stars;
    gl_FragColor = vec4(color, gleam + stars + .36 * crest);
}
`;
