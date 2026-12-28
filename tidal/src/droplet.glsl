#version 300 es
precision highp float;
in vec3 radiance;
out vec4 color;
void main() {
    float radius = length(gl_PointCoord-.5);
    color = vec4(radiance*(1.-smoothstep(.02,.5,radius)),0.);
}
