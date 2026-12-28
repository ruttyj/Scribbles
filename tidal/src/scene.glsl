#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D source;
uniform sampler2D bloom;
out vec4 color;

void main() {
    vec3 c = texture(source,uv).rgb;
    vec3 halo = texture(bloom,uv).rgb;
    c += .92*halo*halo/(1.+halo) + halo*.07;
    // The only tone map: compress linear radiance for the display.
    // Keep structure in the brightest areas where many strands meet.
    vec3 bright = max(c-.55,0.);
    c = min(c,vec3(.55)) + .46*(1.-exp(-bright*2.36));
    c *= 1.03-.48*dot(uv-.5,uv-.5);
    float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711,.005837))));
    color = vec4(c+(grain-.5)*.009,1.);
}
