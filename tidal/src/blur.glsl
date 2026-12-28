#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D source;
uniform vec2 stepSize;
out vec4 color;
void main() {
    vec3 c = texture(source,uv).rgb*.227;
    c += texture(source,uv + 1.385*stepSize).rgb*.316;
    c += texture(source,uv - 1.385*stepSize).rgb*.316;
    c += texture(source,uv + 3.231*stepSize).rgb*.0705;
    c += texture(source,uv - 3.231*stepSize).rgb*.0705;
    color = vec4(c,1.);
}
