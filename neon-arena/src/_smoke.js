import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
window.__SMOKE__ = { rev: THREE.REVISION, hasComposer: !!EffectComposer, hasBloom: !!UnrealBloomPass, hasOutput: !!OutputPass, hasRender: !!RenderPass };
