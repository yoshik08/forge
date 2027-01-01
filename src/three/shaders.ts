import { AdditiveBlending, BackSide, Color, DoubleSide, FrontSide, ShaderMaterial, type IUniform } from 'three';
import { MUSCLES } from '../engine/types';

const N = MUSCLES.length + 1; // last slot is "no muscle"
export interface BodyUniforms {
  [k: string]: IUniform;
  uColor: IUniform<Color[]>; uGlow: IUniform<number[]>; uGrow: IUniform<number[]>;
  uTime: IUniform<number>; uRim: IUniform<Color>; uRim2: IUniform<Color>; uRimGain: IUniform<number>;
  uSeam: IUniform<number>; uAnatomy: IUniform<number>; uEye: IUniform<Color>; uTrim: IUniform<number>;
}
export const bodyUniforms = (): BodyUniforms => ({
  uColor: { value: Array.from({ length: N }, () => new Color('#26384d')) },
  uGlow: { value: Array.from({ length: N }, () => 0) },
  uGrow: { value: Array.from({ length: N }, () => 0.3) },
  uTime: { value: 0 }, uRim: { value: new Color('#00e5ff') }, uRim2: { value: new Color('#00e5ff') }, uRimGain: { value: 0.6 },
  uSeam: { value: 0 }, uAnatomy: { value: 1 }, uEye: { value: new Color('#9fb6c6') }, uTrim: { value: 0 },
});

const HEAD = /* glsl */ `
  attribute vec3 aDelta; attribute vec4 aMask; attribute float aZone;
  uniform float uGrow[${N}];
  #include <common>
  #include <skinning_pars_vertex>
  vec3 forgeGrow(vec3 p) {
    int a = int(aMask.x + .5), b = int(aMask.y + .5);
    float g = mix(uGrow[b], uGrow[a], aMask.z / 255.);
    return p + aDelta * mix(.3, g, clamp(aMask.w / 120., 0., 1.));
  }
`;
const SKIN = /* glsl */ `
    vec3 objectNormal = normal;
    vec3 transformed = forgeGrow(position);
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <skinning_vertex>
`;

export function bodyMaterial(u: BodyUniforms, two = false): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: u, side: two ? DoubleSide : FrontSide,
    vertexShader: /* glsl */ `
      uniform vec3 uColor[${N}]; uniform float uGlow[${N}];
      varying vec3 vN, vV, vCol, vW, vR; varying float vGlow, vEdge, vConf; varying vec4 vZ;
      ${HEAD}
      void main() {
        int a = int(aMask.x + .5), b = int(aMask.y + .5); float m = aMask.z / 255.;
        float s = smoothstep(.34, .66, m);
        vCol = mix(uColor[b], uColor[a], s); vGlow = mix(uGlow[b], uGlow[a], s);
        vConf = aMask.w / 255.; vEdge = (1. - abs(m * 2. - 1.)) * vConf;
        vZ = vec4(aZone == 1. ? 1. : 0., aZone == 2. ? 1. : 0., aZone == 3. ? 1. : 0., aZone > 3.5 ? aZone - 3. : 0.);
        ${SKIN}
        vN = normalize(normalMatrix * objectNormal);
        vec4 mv = modelViewMatrix * vec4(transformed, 1.);
        vV = -mv.xyz; vW = transformed; vR = position;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uRim, uRim2, uEye; uniform float uRimGain, uSeam, uAnatomy, uTime, uTrim;
      varying vec3 vN, vV, vCol, vW, vR; varying float vGlow, vEdge, vConf; varying vec4 vZ;
      void main() {
        float cloth = vZ.w, lapel = 0.;
        // The coat is cut open along a clean curve instead of following the mesh.
        if (cloth > 1.5 && cloth < 2.5 && vR.z > .02 && vR.y > .93) {
          float open = mix(.055, .125, smoothstep(1.02, 1.46, vR.y));
          if (abs(vR.x) < open) discard;
          lapel = smoothstep(.016, .004, abs(vR.x) - open);
        }
        vec3 n = normalize(vN) * (gl_FrontFacing ? 1. : -1.), v = normalize(vV);
        float key = pow(max(dot(n, normalize(vec3(.45, .75, .6))) * .5 + .5, 0.), 2.2);
        float fill = max(dot(n, normalize(vec3(-.8, .1, .35))), 0.);
        float facing = max(dot(n, v), 0.);
        float spec = pow(max(dot(n, normalize(v + normalize(vec3(.45, .75, .6)))), 0.), 42.);
        // Hunter suit: near-black weave, darker gloves and boots, grey mask of a face.
        float top = smoothstep(.985, .992, vR.y), boot = smoothstep(.345, .335, vR.y), sleeve = smoothstep(.245, .262, abs(vR.x));
        vec3 suit = mix(vec3(.0075, .0105, .0165), mix(vec3(.017, .027, .043), vec3(.030, .043, .062), sleeve), top);
        suit = mix(suit, vec3(.0035, .0045, .007), max(boot, vZ.x));
        float belt = smoothstep(.014, .009, abs(vR.y - 1.)) * step(abs(vR.x), .24), cuff = smoothstep(.006, .003, abs(vR.y - .34));
        suit = mix(suit, vec3(.085, .10, .12), vZ.z * (1. - step(.5, cloth)));
        suit *= 1. - .45 * smoothstep(.3, 1., vEdge) * (1. - vZ.z);
        vec3 wear = cloth < 1.5 ? vec3(.0055, .0065, .010) : vec3(.0070, .0082, .0135);
        suit = mix(suit, wear, smoothstep(.3, .7, cloth));
        // Anatomy: each muscle in its own colour over neutral slate.
        vec3 slate = mix(mix(vec3(.030, .046, .068), vec3(.020, .030, .045), vZ.x), vec3(.105, .135, .17), vZ.z);
        vec3 flesh = mix(slate, vCol * .5, smoothstep(.05, .55, vConf)) * (1. - .62 * smoothstep(.5, 1., vEdge));
        // Six-pack and centre line, drawn rather than modelled so they cost no triangles.
        float mid = smoothstep(.02, .06, vR.z) * smoothstep(.99, 1.02, vR.y) * smoothstep(1.30, 1.27, vR.y), ax = abs(vR.x);
        float rows = min(abs(vR.y - 1.085 - ax * .12), min(abs(vR.y - 1.15 - ax * .12), abs(vR.y - 1.215 - ax * .12)));
        float abs_ = mid * max(smoothstep(.006, .001, ax), max(smoothstep(.006, .001, rows) * smoothstep(.078, .06, ax), smoothstep(.007, .002, abs(ax - .08))));
        flesh *= 1. - .38 * abs_;
        suit *= 1. - .30 * abs_ * (1. - vZ.z);
        vec3 base = mix(suit, flesh, uAnatomy * step(cloth, .5));
        vec3 c = base * (.30 + 1.45 * key + .35 * fill) + vec3(.55, .75, .95) * spec * mix(.20, .12, uAnatomy);
        float rim = pow(1. - facing, 2.6) * (cloth > .5 && cloth < 1.5 ? .4 : 1.);
        float sweep = .5 + .5 * sin(vW.y * 3.1 + uTime * .9);
        c += mix(uRim, uRim2, sweep) * rim * uRimGain;
        // Mana lines run along the borders between muscles.
        float pulse = .55 + .45 * sin(vW.y * 9. - uTime * 2.4);
        float line = smoothstep(.16, .02, abs(vConf - .5)) * (1. - vZ.z) * (1. - vZ.x) * .55 + belt + cuff;
        c += mix(uRim, uRim2, sweep) * line * uSeam * pulse * (1. - uAnatomy) * step(cloth, .5);
        c += vCol * vGlow * smoothstep(.15, .6, vConf) * uAnatomy * (.18 + .42 * key) * step(cloth, .5);
        c += uEye * vZ.y * 1.5 + mix(uRim, uRim2, sweep) * max(smoothstep(2.5, 2.9, cloth) * smoothstep(3.6, 3.1, cloth), lapel) * uTrim;
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
  });
}

export interface AuraUniforms { [k: string]: IUniform; uTime: IUniform<number>; uA: IUniform<Color>; uB: IUniform<Color>; uGain: IUniform<number>; uGrow: IUniform<number[]> }
/** A flame-like shell around the same skinned body. */
export function auraMaterial(body: BodyUniforms): { material: ShaderMaterial; uniforms: AuraUniforms } {
  const uniforms: AuraUniforms = { uTime: body.uTime, uA: body.uRim, uB: body.uRim2, uGain: { value: 0 }, uGrow: body.uGrow };
  return {
    uniforms,
    material: new ShaderMaterial({
      uniforms, transparent: true, depthWrite: false, blending: AdditiveBlending, side: BackSide,
      vertexShader: /* glsl */ `
        uniform float uTime, uGain; varying float vH, vF, vK; varying vec3 vP;
        ${HEAD}
        float wave(vec3 p) { return sin(p.x * 11. + uTime * 1.7) * sin(p.y * 7. - uTime * 3.6) * sin(p.z * 9. + uTime * 1.3); }
        void main() {
          ${SKIN}
          float w = wave(transformed) * .5 + .5;
          float lift = smoothstep(.1, 1.9, transformed.y);
          // Hands and feet are many small shells stacked up, so they get far less.
          vK = aZone > .5 && aZone < 1.5 ? .12 : aZone > 2.5 ? .16 : 1.;
          transformed += objectNormal * (.010 + uGain * (.014 + .032 * w) * vK);
          transformed.y += uGain * .05 * w * lift;
          vP = transformed; vH = w;
          vec3 n = normalize(normalMatrix * objectNormal); vec4 mv = modelViewMatrix * vec4(transformed, 1.);
          vF = abs(dot(n, normalize(mv.xyz)));
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uA, uB; uniform float uGain, uTime; varying float vH, vF, vK; varying vec3 vP;
        void main() {
          float band = .5 + .5 * sin(vP.y * 6. - uTime * 2.2 + vP.x * 3.);
          float a = pow(vF, 1.35) * (.16 + .4 * vH) * uGain * vK;
          gl_FragColor = vec4(mix(uA, uB, band) * a * 1.15, a);
          #include <colorspace_fragment>
        }`,
    }),
  };
}
