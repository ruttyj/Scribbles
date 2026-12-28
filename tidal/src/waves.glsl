#version 300 es
precision highp float;

uniform vec4 camera;  // aspect ratio, focal length, horizon, eye height
uniform float height;
uniform vec4 waves[24]; // wavevector, amplitude, phase
uniform vec4 splashes[4];

// Evaluate a wave now, or at a droplet's launch time a short while ago.
vec3 waveAt(vec2 p, float age, out vec3 slope) {
    vec3 offset = vec3(0);
    vec2 gradient = vec2(0);
    float compression = 0.0;

    // Superpose deep-water waves. Each particle describes an orbit which
    // squeezes neighbouring particles together at the top of the wave.
    for (int i=0; i<24; ++i) {
        vec4 wave = waves[i];
        float k = length(wave.xy);
        // The long swells carry the small ripples across their faces.
        vec2 sampleAt = (i < 8) ? p : p + offset.xz*.52;
        float phase = dot(wave.xy, sampleAt) + wave.w - age*sqrt(9.81*k);
        float amplitude = wave.z * (1.0-smoothstep(160., 520., k*p.y));
        float rise = amplitude*sin(phase);
        float run = amplitude*cos(phase);
        offset.y += rise;
        offset.xz += wave.xy*(run/k);
        gradient += wave.xy*run;
        compression += k*rise;
    }
    offset.xz *= min(.97, height*.74);
    offset.y *= height*.85;
    gradient *= height*.85;

    for (int i=0; i<4; ++i) {
        vec4 drop = splashes[i];
        if (drop.w > 0. && drop.z >= age) {
            vec2 delta = p - drop.xy;
            float r = length(delta);
            float d = r - (drop.z-age)*2.5;
            float pulse = drop.w * exp(1.6*age-1.8*d*d);
            offset.y += pulse*cos(9.*d);
            gradient -= delta/max(r, 0.01)*pulse*(9.*sin(9.*d)+3.6*d*cos(9.*d));
            compression += 4.*pulse*cos(9.*d);
        }
    }

    slope = vec3(gradient, compression);
    return vec3(p.x, -camera.w, p.y)+offset;
}

vec4 project(vec3 position) {
    return vec4(position.x*2.*camera.y/camera.x,
                       position.y*2.*camera.y + position.z*(1.-2.*camera.z),
                       position.z-0.5, position.z);
}
