/**
 * ASTRALIS — GLSL library.
 *
 * Every shader obeys four non-negotiable guards:
 *   1. gl_PointSize is clamped to 1..22 and fades near the camera.
 *   2. pow() is only ever applied to max(x, 0.0).
 *   3. normalize() is wrapped where a vector could collapse.
 *   4. final RGB is clamped to 2.2 so UnrealBloomPass cannot white out.
 */
import * as THREE from 'three';

export const GLSL_HEAD = `
  #define PI 3.141592653589793
  #define TAU 6.283185307179586
  vec3 safeNormalize(vec3 v) {
    float l = length(v);
    return l > 0.00001 ? v / l : vec3(0.0, 1.0, 0.0);
  }
  float safePow(float x, float y) { return pow(max(x, 0.0), y); }
  vec3 clampRGB(vec3 c) { return min(max(c, vec3(0.0)), vec3(2.2)); }
`;

export const NOISE_GLSL = `
  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float hash31(vec3 p) {
    p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float vnoise3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float n000 = hash31(i + vec3(0,0,0));
    float n100 = hash31(i + vec3(1,0,0));
    float n010 = hash31(i + vec3(0,1,0));
    float n110 = hash31(i + vec3(1,1,0));
    float n001 = hash31(i + vec3(0,0,1));
    float n101 = hash31(i + vec3(1,0,1));
    float n011 = hash31(i + vec3(0,1,1));
    float n111 = hash31(i + vec3(1,1,1));
    float nx00 = mix(n000, n100, f.x);
    float nx10 = mix(n010, n110, f.x);
    float nx01 = mix(n001, n101, f.x);
    float nx11 = mix(n011, n111, f.x);
    float nxy0 = mix(nx00, nx10, f.y);
    float nxy1 = mix(nx01, nx11, f.y);
    return mix(nxy0, nxy1, f.z);
  }
  float fbm3(vec3 p, int octaves) {
    float sum = 0.0;
    float amp = 0.5;
    float norm = 0.0;
    for (int i = 0; i < 5; i++) {
      if (i >= octaves) break;
      sum += amp * vnoise3(p);
      norm += amp;
      p = p * 2.02 + vec3(11.3, 7.7, 5.1);
      amp *= 0.5;
    }
    return norm > 0.0 ? sum / norm : 0.0;
  }
`;

const POINT_VERTEX = `
  attribute float aSize;
  attribute vec3 aColor;
  uniform float uPixelRatio;
  uniform float uSizeScale;
  uniform float uOpacity;
  varying vec3 vColor;
  varying float vFade;
  void main() {
    vColor = aColor;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float dist = max(-mv.z, 0.001);
    gl_PointSize = clamp(aSize * uSizeScale * uPixelRatio * (240.0 / dist), 1.0, 22.0);
    vFade = smoothstep(0.55, 2.2, dist);
    gl_Position = projectionMatrix * mv;
  }
`;

const POINT_FRAGMENT = `
  uniform float uOpacity;
  varying vec3 vColor;
  varying float vFade;
  ${GLSL_HEAD}
  void main() {
    vec2 c = gl_PointCoord - vec2(0.5);
    float r2 = dot(c, c);
    if (r2 > 0.25) discard;
    float alpha = smoothstep(0.25, 0.0, r2);
    gl_FragColor = vec4(clampRGB(vColor), alpha * vFade * uOpacity);
  }
`;

export function makePointsMaterial({ sizeScale = 1, opacity = 0.9, blending = THREE.AdditiveBlending } = {}) {
  return new THREE.ShaderMaterial({
    vertexShader: POINT_VERTEX,
    fragmentShader: POINT_FRAGMENT,
    uniforms: {
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uSizeScale: { value: sizeScale },
      uOpacity: { value: opacity }
    },
    transparent: true,
    depthWrite: false,
    blending,
    vertexColors: false
  });
}

/* ------------------------------------------------------------------ *
 *  Earth
 * ------------------------------------------------------------------ */
const EARTH_VERTEX = `
  ${GLSL_HEAD}
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vWorld;
  void main() {
    vUv = uv;
    vNormalW = safeNormalize(mat3(modelMatrix) * normal);
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const EARTH_FRAGMENT = `
  uniform sampler2D uDay;
  uniform sampler2D uNight;
  uniform sampler2D uSpec;
  uniform vec3 uSunDir;
  uniform float uNightGain;
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vWorld;
  ${GLSL_HEAD}
  void main() {
    vec3 N = safeNormalize(vNormalW);
    vec3 S = safeNormalize(uSunDir);
    vec3 V = safeNormalize(cameraPosition - vWorld);
    float nl = dot(N, S);
    float day = smoothstep(-0.12, 0.18, nl);

    vec3 dayCol = texture2D(uDay, vUv).rgb;
    vec3 nightCol = texture2D(uNight, vUv).rgb;
    float specMask = texture2D(uSpec, vUv).r;

    vec3 col = dayCol * (max(nl, 0.0) * 1.15 + 0.035);
    vec3 city = nightCol * vec3(1.0, 0.82, 0.55);
    col += city * (1.0 - day) * (1.15 + uNightGain);

    vec3 H = safeNormalize(S + V);
    // A tight, restrained ocean glint: the subsolar South Atlantic should
    // read as water catching the Sun, not as a blown-out white disc.
    float spec = safePow(max(dot(N, H), 0.0), 120.0) * specMask * day;
    col += vec3(1.0, 0.92, 0.78) * spec * 0.42;

    float rim = safePow(1.0 - max(dot(N, V), 0.0), 3.0);
    float term = smoothstep(0.26, -0.12, abs(nl));
    col += vec3(1.0, 0.52, 0.22) * rim * term * 0.24;
    col += vec3(0.22, 0.38, 0.65) * rim * day * 0.08;

    gl_FragColor = vec4(clampRGB(col), 1.0);
  }
`;

export function createEarthMaterial(textures) {
  return new THREE.ShaderMaterial({
    vertexShader: EARTH_VERTEX,
    fragmentShader: EARTH_FRAGMENT,
    uniforms: {
      uDay: { value: textures.get('earth-day') },
      uNight: { value: textures.get('earth-night') },
      uSpec: { value: textures.get('earth-specular') },
      uSunDir: { value: new THREE.Vector3(1, 0, 0) },
      uNightGain: { value: 0.25 }
    }
  });
}

export function createCloudMaterial(textures, opacity = 0.5) {
  return new THREE.ShaderMaterial({
    vertexShader: EARTH_VERTEX,
    fragmentShader: `
      uniform sampler2D uDay;
      uniform vec3 uSunDir;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vWorld;
      ${GLSL_HEAD}
      void main() {
        vec3 N = safeNormalize(vNormalW);
        float nl = max(dot(N, safeNormalize(uSunDir)), 0.0);
        vec4 tex = texture2D(uDay, vUv);
        float luma = max(max(tex.r, tex.g), tex.b);
        float alpha = smoothstep(0.015, 0.42, luma) * uOpacity;
        vec3 col = vec3(1.0, 0.99, 0.97) * (0.08 + nl * 0.95);
        gl_FragColor = vec4(clampRGB(col), alpha);
      }
    `,
    uniforms: {
      uDay: { value: textures.get('earth-clouds') },
      uSunDir: { value: new THREE.Vector3(1, 0, 0) },
      uOpacity: { value: opacity }
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending
  });
}

const ATMO_FRAG = `
  uniform vec3 uColor;
  uniform vec3 uSunDir;
  uniform float uIntensity;
  varying vec3 vNormalV;
  varying vec3 vViewDir;
  varying vec3 vNormalW;
  ${GLSL_HEAD}
  void main() {
    vec3 N = safeNormalize(vNormalV);
    float rim = safePow(max(0.72 - dot(N, safeNormalize(vViewDir)), 0.0), 3.2);
    float lit = smoothstep(-0.35, 0.45, dot(safeNormalize(vNormalW), safeNormalize(uSunDir)));
    vec3 col = uColor * rim * (0.35 + lit * 0.95) * uIntensity;
    gl_FragColor = vec4(clampRGB(col), rim * (0.28 + lit * 0.72));
  }
`;

export function createAtmosphereMaterial({ color = 0x5fa8ff, intensity = 1.0 } = {}) {
  return new THREE.ShaderMaterial({
    vertexShader: `
      ${GLSL_HEAD}
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      varying vec3 vNormalW;
      void main() {
        vNormalV = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mv.xyz);
        vNormalW = safeNormalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: ATMO_FRAG,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uSunDir: { value: new THREE.Vector3(1, 0, 0) },
      uIntensity: { value: intensity }
    },
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending
  });
}

const AURORA_FRAG = `
  uniform float uTime;
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec3 vLocal;
  ${GLSL_HEAD}
  ${NOISE_GLSL}
  void main() {
    vec3 p = safeNormalize(vLocal);
    float r = length(vLocal.xz);
    float ring = smoothstep(0.72, 0.98, r) * (1.0 - smoothstep(0.98, 1.03, r));
    float wobble = fbm3(vec3(p.x * 3.0, p.z * 3.0, uTime * 0.12), 3);
    float arc = smoothstep(0.28, 0.78, wobble + 0.18 * sin(atan(p.z, p.x) * 5.0 + uTime * 0.25));
    float alpha = ring * arc * uOpacity;
    gl_FragColor = vec4(clampRGB(uColor * (0.8 + arc)), alpha);
  }
`;

export function createAuroraMaterial(color = 0x54ffc8) {
  return new THREE.ShaderMaterial({
    vertexShader: `
      varying vec3 vLocal;
      void main() {
        vLocal = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: AURORA_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: 0.55 }
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  });
}

/* ------------------------------------------------------------------ *
 *  Sun, coronae and glow sprites
 * ------------------------------------------------------------------ */
export function createSunMaterial(texture) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: texture },
      uTime: { value: 0 }
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalV;
      void main() {
        vUv = uv;
        vNormalV = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormalV;
      ${GLSL_HEAD}
      ${NOISE_GLSL}
      void main() {
        vec2 uv = vUv;
        float n = fbm3(vec3(uv * 9.0, uTime * 0.05), 3);
        vec3 tex = texture2D(uMap, uv + vec2(n * 0.002, 0.0)).rgb;
        float limb = safePow(max(1.0 - dot(safeNormalize(vNormalV), vec3(0.0, 0.0, 1.0)), 0.0), 2.0);
        vec3 col = tex * (1.25 + n * 0.5) + vec3(1.0, 0.52, 0.12) * limb * 0.8;
        gl_FragColor = vec4(clampRGB(col), 1.0);
      }
    `
  });
}

const glowCache = new Map();
export function glowTexture(color = 0xffb262) {
  const key = String(color);
  if (glowCache.has(key)) return glowCache.get(key);
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  const col = new THREE.Color(color);
  const rgb = `${Math.round(col.r * 255)},${Math.round(col.g * 255)},${Math.round(col.b * 255)}`;
  g.addColorStop(0, `rgba(255,255,255,0.95)`);
  g.addColorStop(0.16, `rgba(${rgb},0.75)`);
  g.addColorStop(0.45, `rgba(${rgb},0.22)`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  glowCache.set(key, tex);
  return tex;
}

export function makeGlow(color, size = 1, opacity = 0.8) {
  const mat = new THREE.SpriteMaterial({
    map: glowTexture(color),
    color: 0xffffff,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: true
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.setScalar(size);
  return sprite;
}

/* ------------------------------------------------------------------ *
 *  Volumetric nebulae (layered procedural shells)
 * ------------------------------------------------------------------ */
export function createNebulaMaterial({ colorA = 0xff4f8b, colorB = 0x56a8ff, seed = 0, opacity = 0.5, octaves = 3 } = {}) {
  return new THREE.ShaderMaterial({
    vertexShader: `
      varying vec3 vLocal;
      varying vec3 vView;
      void main() {
        vLocal = normalize(position);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      uniform float uSeed;
      uniform float uOpacity;
      varying vec3 vLocal;
      varying vec3 vView;
      ${GLSL_HEAD}
      ${NOISE_GLSL}
      void main() {
        vec3 p = safeNormalize(vLocal);
        float facing = abs(dot(p, safeNormalize(vView)));
        float shell = smoothstep(1.0, 0.35, facing);
        vec3 q = p * 2.4 + vec3(uSeed, uSeed * 0.7, uSeed * 1.3) + vec3(0.0, uTime * 0.006, 0.0);
        float n1 = fbm3(q, 4);
        float n2 = fbm3(q * 1.9 + vec3(4.2, 1.3, 8.7), 3);
        float density = smoothstep(0.36, 0.82, n1 * 0.72 + n2 * 0.4);
        float knots = smoothstep(0.55, 0.95, n2) * 0.55;
        vec3 col = mix(uColorA, uColorB, clamp(n2 * 1.4, 0.0, 1.0));
        col += vec3(1.0, 0.72, 0.48) * knots * 0.6;
        float alpha = density * shell * uOpacity;
        gl_FragColor = vec4(clampRGB(col * (0.8 + density)), alpha);
      }
    `,
    uniforms: {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color(colorA) },
      uColorB: { value: new THREE.Color(colorB) },
      uSeed: { value: seed },
      uOpacity: { value: opacity }
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide
  });
}

/* ------------------------------------------------------------------ *
 *  Galaxy points — differential rotation in the vertex shader
 * ------------------------------------------------------------------ */
export function createGalaxyMaterial({ sizeScale = 1, opacity = 0.85 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uSizeScale: { value: sizeScale },
      uOpacity: { value: opacity }
    },
    vertexShader: `
      attribute float aSize;
      attribute vec3 aColor;
      attribute float aRadius;
      attribute float aTheta;
      attribute float aY;
      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uSizeScale;
      varying vec3 vColor;
      varying float vFade;
      void main() {
        // Inner orbits turn faster: a real differential rotation profile.
        float speed = 0.055 / (0.55 + aRadius * 0.11);
        float ang = aTheta + uTime * speed;
        vec3 p = vec3(cos(ang) * aRadius, aY, sin(ang) * aRadius);
        vColor = aColor;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float dist = max(-mv.z, 0.001);
        gl_PointSize = clamp(aSize * uSizeScale * uPixelRatio * (250.0 / dist), 1.0, 22.0);
        vFade = smoothstep(0.4, 2.0, dist);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: POINT_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
}

/* ------------------------------------------------------------------ *
 *  Black hole accretion disk + jets
 * ------------------------------------------------------------------ */
export function createAccretionMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      varying vec3 vPos;
      void main() {
        vPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vPos;
      ${GLSL_HEAD}
      ${NOISE_GLSL}
      void main() {
        float r = length(vPos.xz);
        float ang = atan(vPos.z, vPos.x);
        float inner = smoothstep(1.7, 2.35, r);
        float outer = 1.0 - smoothstep(5.4, 6.8, r);
        float band = fbm3(vec3(cos(ang) * 3.2, sin(ang) * 3.2, r * 2.6 - uTime * 0.55), 3);
        float doppler = 0.55 + 0.85 * max(cos(ang), 0.0);
        float alpha = inner * outer * (0.35 + band * 0.85) * doppler;
        vec3 col = mix(vec3(1.0, 0.36, 0.08), vec3(0.62, 0.8, 1.0), clamp(band * 1.3, 0.0, 1.0));
        col += vec3(1.0, 0.68, 0.3) * safePow(max(1.0 - r / 3.6, 0.0), 2.0);
        gl_FragColor = vec4(clampRGB(col), clamp(alpha, 0.0, 0.88));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  });
}

/* ------------------------------------------------------------------ *
 *  Saturn's ring shadow (planet shadow cast on the ring plane)
 * ------------------------------------------------------------------ */
export function createRingMaterial(texture) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: texture },
      uSunDir: { value: new THREE.Vector3(1, 0, 0) },
      uPlanetCenter: { value: new THREE.Vector3() },
      uPlanetRadius: { value: 1.9 }
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorld;
      void main() {
        vUv = uv;
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform vec3 uSunDir;
      uniform vec3 uPlanetCenter;
      uniform float uPlanetRadius;
      varying vec2 vUv;
      varying vec3 vWorld;
      ${GLSL_HEAD}
      void main() {
        vec4 tex = texture2D(uMap, vUv);
        float luma = max(max(tex.r, tex.g), tex.b);
        float alpha = max(tex.a, luma);
        vec3 S = safeNormalize(uSunDir);
        vec3 rel = vWorld - uPlanetCenter;
        float along = dot(rel, S);
        vec3 perp = rel - S * along;
        float dist = length(perp);
        float shadow = 1.0;
        if (along < 0.0) {
          shadow = mix(0.18, 1.0, smoothstep(uPlanetRadius * 0.88, uPlanetRadius * 1.15, dist));
        }
        vec3 col = tex.rgb * (0.6 + 0.55 * shadow);
        gl_FragColor = vec4(clampRGB(col), alpha * 0.92);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false
  });
}

/* ------------------------------------------------------------------ *
 *  Comet tails
 * ------------------------------------------------------------------ */
export function createCometTailMaterial(color = 0x8ec5ff, opacity = 0.6) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity }
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalV;
      void main() {
        vUv = uv;
        vNormalV = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalV;
      ${GLSL_HEAD}
      ${NOISE_GLSL}
      void main() {
        float along = clamp(vUv.y, 0.0, 1.0);
        float streak = fbm3(vec3(vUv.x * 4.0, vUv.y * 9.0, uTime * 0.15), 2);
        float alpha = safePow(along, 1.35) * (0.28 + streak * 0.72) * uOpacity;
        float edge = 1.0 - abs(dot(safeNormalize(vNormalV), vec3(0.0, 0.0, 1.0)));
        alpha *= 0.35 + edge * 0.65;
        gl_FragColor = vec4(clampRGB(uColor * (0.8 + streak)), alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  });
}

/* ------------------------------------------------------------------ *
 *  Spaceship engine glow
 * ------------------------------------------------------------------ */
export function createThrusterMaterial(color = 0x69b8ff) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(color) },
      uPower: { value: 0.5 }
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uPower;
      varying vec2 vUv;
      ${GLSL_HEAD}
      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      void main() {
        float flicker = 0.82 + 0.18 * hash21(vec2(floor(uTime * 30.0), 1.0));
        float core = safePow(max(1.0 - vUv.y, 0.0), 1.4);
        vec3 col = mix(uColor, vec3(1.0), core * 0.7) * (1.5 + uPower * 1.4) * flicker;
        gl_FragColor = vec4(clampRGB(col), (0.25 + core * 0.7) * uPower);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  });
}

/** A crisp tiny sun/star halo used when bloom is disabled (LOW tier). */
export function makeStarGlow(color, size) {
  return makeGlow(color, size, 0.85);
}
