#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D source;
uniform sampler2D bloom;
uniform sampler2D sky;
uniform float horizon;
out vec4 color;

void main() {
    vec4 water = texture(source,uv);
    vec3 c = water.rgb*1.46;
    vec3 halo = texture(bloom,uv).rgb*1.46;
    c += halo*halo*.46 + halo*.07;
    // Keep structure in the brightest areas where many strands meet.
    vec3 bright = max(c-.55,0.);
    c = min(c,vec3(.55)) + .46*(1.-exp(-bright*2.36));
    c *= 1.03-.48*dot(uv-.5,uv-.5);
    if (water.a < 1.) {
        c += texture(sky,vec2(uv.x,1.-(1.-uv.y)/horizon)).rgb*(1.-water.a);
    }
    float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711,.005837))));
    color = vec4(c+(grain-.5)*.009,1.);
}
