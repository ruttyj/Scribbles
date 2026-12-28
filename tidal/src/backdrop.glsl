#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D sky;
uniform float horizon;
out vec4 color;
void main() {
    color = vec4(texture(sky,vec2(uv.x,1.-(1.-uv.y)/horizon)).rgb,1.);
}
