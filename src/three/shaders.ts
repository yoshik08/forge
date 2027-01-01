import { Color, ShaderMaterial, type IUniform } from 'three';
import { MUSCLES } from '../engine/types';

const N = MUSCLES.length + 1; // last slot is "no muscle"
export interface BodyUniforms { [k: string]: IUniform; uColor: IUniform<Color[]>; uGrow: IUniform<number[]> }
export const bodyUniforms = (): BodyUniforms => ({
  uColor: { value: Array.from({ length: N }, () => new Color('#2c2c30')) },
  uGrow: { value: Array.from({ length: N }, () => 0.35) },
});

/** A matte mannequin lit by one soft key light and a thin white edge, with each muscle in its own colour. */
export const bodyMaterial = (uniforms: BodyUniforms): ShaderMaterial => new ShaderMaterial({
  uniforms,
  vertexShader: /* glsl */ `
    attribute vec3 aDelta; attribute vec4 aMask; attribute float aZone;
    uniform float uGrow[${N}]; uniform vec3 uColor[${N}];
    varying vec3 vN, vV, vCol, vR; varying float vEdge, vConf, vPlain;
    #include <common>
    #include <skinning_pars_vertex>
    void main() {
      int a = int(aMask.x + .5), b = int(aMask.y + .5); float m = aMask.z / 255.;
      vCol = mix(uColor[b], uColor[a], smoothstep(.34, .66, m));
      vConf = aMask.w / 255.; vEdge = (1. - abs(m * 2. - 1.)) * vConf; vPlain = aZone > .5 ? 1. : 0.;
      vec3 objectNormal = normal;
      vec3 transformed = position + aDelta * mix(.3, mix(uGrow[b], uGrow[a], m), clamp(aMask.w / 120., 0., 1.));
      #include <skinbase_vertex>
      #include <skinnormal_vertex>
      #include <skinning_vertex>
      vN = normalize(normalMatrix * objectNormal); vR = position;
      vec4 mv = modelViewMatrix * vec4(transformed, 1.); vV = -mv.xyz;
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */ `
    varying vec3 vN, vV, vCol, vR; varying float vEdge, vConf, vPlain;
    void main() {
      vec3 n = normalize(vN), v = normalize(vV), l = normalize(vec3(.45, .8, .55));
      float key = pow(max(dot(n, l) * .5 + .5, 0.), 2.4), spec = pow(max(dot(n, normalize(v + l)), 0.), 36.);
      vec3 c = mix(vec3(.022), vCol, smoothstep(.05, .55, vConf) * (1. - vPlain));
      c *= 1. - .6 * smoothstep(.45, 1., vEdge) * (1. - vPlain);
      // Abs are drawn rather than modelled, so they cost no triangles.
      float mid = smoothstep(.02, .06, vR.z) * smoothstep(.99, 1.02, vR.y) * smoothstep(1.30, 1.27, vR.y), ax = abs(vR.x);
      float rows = min(abs(vR.y - 1.085 - ax * .12), min(abs(vR.y - 1.15 - ax * .12), abs(vR.y - 1.215 - ax * .12)));
      c *= 1. - .4 * mid * max(smoothstep(.006, .001, ax), max(smoothstep(.006, .001, rows) * smoothstep(.078, .06, ax), smoothstep(.007, .002, abs(ax - .08))));
      c = c * (.16 + 1.25 * key) + vec3(.07) * spec + vec3(.20) * pow(1. - max(dot(n, v), 0.), 3.);
      gl_FragColor = vec4(c, 1.);
      #include <colorspace_fragment>
    }`,
});
