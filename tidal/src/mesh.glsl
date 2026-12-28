// xz on the still ocean, depth below its skin and relative strand intensity
layout(location=0) in vec4 node;
out vec3 position;
out vec3 slope;
out vec2 strand;

void main() {
    strand = node.zw;
    position = waveAt(node.xy, 0., slope);
    position.y -= node.z;
    if (node.z > 0.) {
        // The incoming ray bends toward the local normal under water.
        // Back-project it to estimate where this submerged node appears.
        vec3 normal = normalize(vec3(-slope.x,max(.4,1.-.65*slope.z),-slope.y));
        vec3 ray = refract(normalize(position),normal,1./1.333);
        position -= ray * (.74*node.z / max(.54,-ray.y));
    }
    gl_Position = project(position);
}
