/**
 * ASTRALIS — GLSL shader library.
 *
 * Every material is hand-authored for the r170 renderer:
 *  - Earth day/night/specular/normal PBR-inspired surface
 *  - Directional Rayleigh atmosphere rim (sun-lit limb only)
 *  - Saturn ring albedo + analytic planetary shadow cylinder
 *  - Convective solar photosphere + volumetric corona
 *  - Relativistic black-hole photon ring + Doppler-beamed accretion disk
 *  - GPU star / galaxy / nebula / Oort point systems
 *
 * All shaders include the logarithmic-depth chunks so they remain depth
 * correct with `logarithmicDepthBuffer: true`.
 */
import * as THREE from 'three';

export const SIMPLEX_3D = /* glsl */`
vec3 astMod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 astMod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 astPermute(vec4 x) { return astMod289(((x * 34.0) + 1.0) * x); }
vec4 astTaylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i  = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = astMod289(i);
  vec4 p = astPermute(astPermute(astPermute(
      i.z + vec4(0.0, i1.z, i2.z, 1.0))
    + i.y + vec4(0.0, i1.y, i2.y, 1.0))
    + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = astTaylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}
float fbm3(vec3 p) {
  float f = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    f += a * snoise(p);
    p = p * 2.03 + vec3(17.1, 9.2, 33.7);
    a *= 0.5;
  }
  return f;
}
`;

export const NOISE_FULL = SIMPLEX_3D + /* glsl */`
float fbm(vec3 p) {
  float f = 0.0, a = 0.5;
  for (int i = 0; i < 6; i++) {
    f += a * snoise(p);
    p *= 2.02;
    a *= 0.5;
  }
  return f;
}
float ridged(vec3 p) {
  float f = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) {
    f += a * (1.0 - abs(snoise(p)));
    p *= 2.06;
    a *= 0.5;
  }
  return f;
}
`;

/**
 * Shared numerical guardrails. Every custom shader gets these helpers so a
 * zero-length vector, a negative pow() base or an HDR runaway cannot produce
 * NaN/Inf pixels that UnrealBloomPass would smear across the frame.
 */
export const SAFE_MATH = /* glsl */`
float astSq(float x) { return x * x; }
float astSafeDenom(float x) { return max(abs(x), 1e-5); }
vec3 astNormalize(vec3 v) { return v / max(length(v), 1e-5); }
// HDR values above 2.5 are the only ones UnrealBloomPass can smear across the
// frame, so every custom shader exits through these caps instead of raw vec4.
vec3 astSafeColor(vec3 c) { return min(max(c, vec3(0.0)), vec3(2.5)); }
float astSafeAlpha(float a) { return clamp(a, 0.0, 1.0); }
// Additive point sprites must vanish before they can fill the viewport.
float astNearFade(float dist) { return smoothstep(0.35, 2.0, dist); }
vec4 astOutput(vec3 c, float a) { return vec4(astSafeColor(c), astSafeAlpha(a)); }
`;

/* ================================================================== *
 *  EARTH — day / night / ocean glint / normal relief / twilight
 * ================================================================== */
export const earthVertexShader = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SAFE_MATH}
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vPosW;
varying mat3 vTBN;

void main() {
  vUv = uv;
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vPosW = worldPosition.xyz;
  vNormalW = astNormalize(mat3(modelMatrix) * normal);
  vec3 up = abs(vNormalW.y) > 0.999 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
  vec3 tangent = astNormalize(cross(up, vNormalW));
  vec3 bitangent = astNormalize(cross(vNormalW, tangent));
  vTBN = mat3(tangent, bitangent, vNormalW);
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
  #include <logdepthbuf_vertex>
}
`;

export const earthFragmentShader = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${SAFE_MATH}
uniform sampler2D uDayMap;
uniform sampler2D uNightMap;
uniform sampler2D uNormalMap;
uniform sampler2D uSpecularMap;
uniform sampler2D uCloudMap;
uniform vec3  uSunDirection;
uniform float uNightIntensity;
uniform float uSpecularIntensity;
uniform float uCloudShadow;
uniform float uRelief;
uniform float uTime;

varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vPosW;
varying mat3 vTBN;

void main() {
  #include <logdepthbuf_fragment>

  vec3 sampleNormal = texture2D(uNormalMap, vUv).xyz * 2.0 - 1.0;
  sampleNormal.xy *= uRelief;
  sampleNormal = astNormalize(sampleNormal);
  vec3 N = astNormalize(vTBN * sampleNormal);
  vec3 geoN = astNormalize(vNormalW);
  vec3 L = astNormalize(uSunDirection);
  vec3 V = astNormalize(cameraPosition - vPosW);
  float ndl = dot(geoN, L);
  float reliefLight = max(dot(N, L), 0.0);

  // Smooth astronomical terminator with a narrow civil-twilight band.
  float day = smoothstep(-0.10, 0.13, ndl);
  float nightMask = 1.0 - smoothstep(-0.16, 0.06, ndl);

  vec3 dayColor = texture2D(uDayMap, vUv).rgb;
  vec3 nightColor = texture2D(uNightMap, vUv).rgb;

  // Ocean-only specular glint. The supplied LUT is a land mask:
  // white = continents, black = water, so invert it for the ocean lobe.
  float ocean = 1.0 - smoothstep(0.18, 0.74, texture2D(uSpecularMap, vUv).r);
  vec3 H = astNormalize(L + V);
  float specBase = pow(clamp(dot(N, H), 0.0, 1.0), 220.0);
  float specWide = pow(clamp(dot(N, H), 0.0, 1.0), 26.0) * 0.16;
  float glint = (specBase + specWide) * ocean * smoothstep(0.015, 0.16, ndl) * uSpecularIntensity;

  // Cloud deck shadow, offset slightly by solar azimuth so relief reads.
  vec2 cloudOffset = vec2(0.0018, 0.0009) * (1.0 - clamp(ndl, 0.0, 1.0));
  float cloud = texture2D(uCloudMap, vUv + cloudOffset).r;
  float cloudShadow = 1.0 - cloud * uCloudShadow * smoothstep(0.02, 0.4, ndl);

  // Diffuse: relief normals only modulate the lit side, preserving night side.
  float diffuse = mix(ndl * 0.94, reliefLight, 0.55);
  vec3 color = dayColor * max(diffuse, 0.0) * cloudShadow * 0.985;

  // Warm Rayleigh/ozone twilight band hugging the terminator.
  float terminator = exp(-astSq(ndl / 0.145));
  vec3 twilight = vec3(1.0, 0.34, 0.07) * terminator * 0.30;
  twilight += vec3(0.86, 0.26, 0.12) * exp(-astSq((ndl - 0.18) / 0.22)) * 0.055;
  color += dayColor * twilight;

  // Faint airglow / ambient earthshine on the night hemisphere.
  color += dayColor * vec3(0.008, 0.012, 0.02);

  // City lights: high-contrast golden sodium/mercury glow only on the true
  // night side. The 8K night map is normalised so dim villages survive while
  // metropolitan cores bloom without washing the hemisphere grey.
  float cityNoise = 1.0 - cloud * 0.62;
  float cityLuma = max(max(nightColor.r, nightColor.g), nightColor.b);
  float cityMask = smoothstep(0.015, 0.34, cityLuma);
  vec3 city = pow(clamp(nightColor, vec3(0.0), vec3(1.0)), vec3(0.88));
  city *= vec3(1.18, 0.80, 0.40);
  city *= (0.30 + cityMask * 1.65) * nightMask * cityNoise * uNightIntensity;
  city += vec3(0.95, 0.55, 0.18) * smoothstep(0.55, 0.92, cityLuma) * nightMask * cityNoise * 0.45 * uNightIntensity;
  color += city;

  // Solar glint is a mirror-white specular lobe over oceans only.
  color += vec3(1.0, 0.97, 0.9) * glint * 2.1;

  // Very subtle cool rim from atmospheric scattering at grazing angles.
  float fres = pow(clamp(1.0 - dot(geoN, V), 0.0, 1.0), 3.2);
  color += vec3(0.20, 0.42, 0.78) * fres * max(ndl + 0.25, 0.0) * 0.10;

  gl_FragColor = astOutput(color, 1.0);
}
`;

/* ================================================================== *
 *  Directional Rayleigh atmosphere rim
 * ================================================================== */
export const atmosphereVertexShader = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SAFE_MATH}
varying vec3 vNormalW;
varying vec3 vPosW;
void main() {
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vPosW = worldPosition.xyz;
  vNormalW = astNormalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
  #include <logdepthbuf_vertex>
}
`;

export const atmosphereFragmentShader = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${SAFE_MATH}
uniform vec3  uColor;
uniform vec3  uSunDirection;
uniform float uIntensity;
uniform float uPower;
uniform float uOpacity;
uniform float uForwardScatter;

varying vec3 vNormalW;
varying vec3 vPosW;

void main() {
  #include <logdepthbuf_fragment>
  vec3 N = astNormalize(vNormalW);
  vec3 V = astNormalize(cameraPosition - vPosW);
  vec3 L = astNormalize(uSunDirection);

  float fresnel = pow(clamp(1.0 - dot(N, V), 0.0, 1.0), uPower);
  float lit = smoothstep(-0.28, 0.34, dot(N, L));
  float forward = pow(clamp(dot(-V, L), 0.0, 1.0), 5.0) * uForwardScatter;
  // Thicker optical path at grazing angles on the sun-lit limb.
  float limb = smoothstep(0.0, 0.65, fresnel);

  vec3 color = uColor * (limb * lit * uIntensity + forward * lit * 0.45);
  float alpha = clamp(limb * uOpacity * lit + forward * 0.10, 0.0, 1.0);
  gl_FragColor = astOutput(color, alpha);
}
`;

/* ================================================================== *
 *  SUN — convective photosphere
 * ================================================================== */
export const sunVertexShader = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SAFE_MATH}
varying vec2 vUv;
varying vec3 vPosW;
varying vec3 vNormalW;
void main() {
  vUv = uv;
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vPosW = worldPosition.xyz;
  vNormalW = astNormalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
  #include <logdepthbuf_vertex>
}
`;

export const sunFragmentShader = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${SAFE_MATH}
uniform sampler2D uMap;
uniform float uTime;
uniform float uIntensity;
varying vec2 vUv;
varying vec3 vPosW;
varying vec3 vNormalW;
${NOISE_FULL}

void main() {
  #include <logdepthbuf_fragment>
  vec3 N = astNormalize(vNormalW);
  vec3 V = astNormalize(cameraPosition - vPosW);
  float mu = clamp(dot(N, V), 0.0, 1.0);

  float t = uTime * 0.018;
  float n1 = fbm(vPosW * 0.42 + vec3(0.0, t, t * 0.37));
  float n2 = fbm(vPosW * 1.55 - vec3(t * 1.4, 0.0, 0.0));
  float n3 = ridged(vPosW * 3.4 + vec3(t * 2.0));
  float granulation = clamp(n1 * 0.55 + n2 * 0.32 + n3 * 0.22, -1.0, 1.0);
  float supergranule = smoothstep(-0.15, 0.85, granulation);

  // Sunspot cavities are sparse and cool.
  float spots = smoothstep(0.58, 0.78, fbm(vPosW * 1.9 + vec3(41.0, t * 0.4, 7.0)));
  spots *= smoothstep(0.35, 0.65, fbm(vPosW * 0.7 + 9.0));

  // The source photosphere map is strongly orange; rebalance it toward
  // neutral so the disk reads yellow-white at disk center, gold at the limb.
  vec3 mapColor = texture2D(uMap, vUv).rgb;
  float mapLuma = dot(mapColor, vec3(0.2126, 0.7152, 0.0722));
  mapColor = mix(vec3(mapLuma), mapColor, 0.30);
  vec3 deep = vec3(0.60, 0.16, 0.03);
  vec3 orange = vec3(1.0, 0.52, 0.13);
  vec3 gold = vec3(1.0, 0.80, 0.42);
  vec3 white = vec3(1.0, 0.98, 0.92);

  vec3 color = mix(deep, orange, smoothstep(0.15, 0.65, supergranule));
  color = mix(color, gold, smoothstep(0.55, 0.95, supergranule));
  color = mix(color, white, pow(max(1.0 - mu, 0.0), 1.1) * 0.10 + pow(max(supergranule, 0.0), 3.0) * 0.20);
  color = mix(color, deep * 0.55, spots * 0.55);

  // Limb darkening: the photosphere cools toward the solar limb.
  float limb = pow(clamp(mu, 0.0, 1.0), 0.38);
  color *= mix(0.42, 1.12, limb);

  // Chromospheric hot rim just before the limb falls away.
  float rim = pow(max(1.0 - mu, 0.0), 14.0);
  color += vec3(1.0, 0.45, 0.10) * rim * 1.2;

  color *= mapColor * 0.45 + 0.72;
  color *= uIntensity;
  gl_FragColor = astOutput(color, 1.0);
}
`;

export const coronaVertexShader = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SAFE_MATH}
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
}
`;

export const coronaFragmentShader = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${SAFE_MATH}
uniform float uTime;
uniform float uIntensity;
uniform vec3 uColor;
varying vec2 vUv;
${SIMPLEX_3D}
void main() {
  #include <logdepthbuf_fragment>
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float a = atan(p.y, p.x);
  float rays = 0.0;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    rays += (0.5 + 0.5 * snoise(vec3(cos(a) * (2.0 + fi), sin(a) * (2.0 + fi), uTime * 0.03 + fi * 7.0))) * exp(-r * (3.0 + fi * 1.6));
  }
  float halo = exp(-max(r - 0.34, 0.0) * 6.0) * 0.8;
  float edge = smoothstep(1.0, 0.55, r);
  float alpha = (rays * 0.36 + halo * 0.32) * edge;
  alpha *= smoothstep(0.28, 0.42, r);
  vec3 color = mix(uColor, vec3(1.0, 0.92, 0.72), exp(-r * 2.0));
  gl_FragColor = astOutput(color * uIntensity, alpha);
}
`;

/* ================================================================== *
 *  SATURN RINGS — albedo strip + analytic shadow cylinder
 * ================================================================== */
export const ringVertexShader = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SAFE_MATH}
attribute float aRadial;
varying float vRadial;
varying vec3 vPosW;
varying vec3 vNormalW;
void main() {
  vRadial = aRadial;
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vPosW = worldPosition.xyz;
  vNormalW = astNormalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
  #include <logdepthbuf_vertex>
}
`;

export const ringFragmentShader = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${SAFE_MATH}
uniform sampler2D uRingMap;
uniform vec3  uSunDirection;
uniform vec3  uPlanetCenter;
uniform float uPlanetRadius;
uniform vec3  uTint;
uniform float uOpacity;
uniform float uTime;
varying float vRadial;
varying vec3 vPosW;
varying vec3 vNormalW;

void main() {
  #include <logdepthbuf_fragment>
  vec3 mapColor = texture2D(uRingMap, vec2(clamp(vRadial, 0.004, 0.996), 0.5)).rgb;
  vec4 strip = texture2D(uRingMap, vec2(clamp(vRadial, 0.004, 0.996), 0.5));
  float density = strip.a;
  if (density < 0.01) discard;

  vec3 L = astNormalize(uSunDirection);
  vec3 V = astNormalize(cameraPosition - vPosW);
  vec3 N = astNormalize(vNormalW);

  // Analytic shadow cylinder: Saturn's sphere projected along the solar axis.
  vec3 rel = vPosW - uPlanetCenter;
  float along = dot(rel, L); // negative when the ring point is behind the planet
  vec3 perp = rel - L * along;
  float perpDist = length(perp);
  float behind = smoothstep(0.0, uPlanetRadius * 0.55, -along);
  float penumbra = smoothstep(uPlanetRadius * 1.04, uPlanetRadius * 0.90, perpDist);
  float shadow = 1.0 - behind * penumbra * 0.94;

  // Ring particle forward-scattering toward the camera when back-lit.
  float fwd = pow(clamp(dot(-V, L), 0.0, 1.0), 3.0);
  float fine = 0.92 + 0.08 * sin(vRadial * 1900.0 + uTime * 0.02);
  vec3 color = (mapColor * 2.15 + uTint * 0.12) * (0.60 + 0.48 * density) * fine;
  color += uTint * fwd * 0.20;
  color *= shadow;

  float alpha = clamp(density * uOpacity * (0.72 + fwd * 0.22), 0.0, 1.0);
  gl_FragColor = astOutput(color, alpha);
}
`;

/* ================================================================== *
 *  RELATIVISTIC BLACK HOLE — accretion disk & photon ring
 * ================================================================== */
export const accretionVertexShader = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SAFE_MATH}
attribute float aRadial;
attribute float aAngle;
varying float vRadial;
varying float vAngle;
varying vec3 vPosW;
void main() {
  vRadial = aRadial;
  vAngle = aAngle;
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vPosW = worldPosition.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
  #include <logdepthbuf_vertex>
}
`;

export const accretionFragmentShader = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${SAFE_MATH}
uniform float uTime;
uniform float uIntensity;
varying float vRadial;
varying float vAngle;
varying vec3 vPosW;
${SIMPLEX_3D}

void main() {
  #include <logdepthbuf_fragment>
  vec3 V = astNormalize(cameraPosition - vPosW);
  float r = vRadial; // 0 = ISCO, 1 = outer edge
  // Keplerian shear plus a radial twist. Sampling noise on a spiral rather
  // than concentric circles avoids the engraved-record banding visible at 4K.
  float spiral = vAngle + uTime * (0.24 / pow(max(0.25 + r, 1e-4), 1.5)) + r * 2.6;
  vec2 q = vec2(cos(spiral), sin(spiral)) * (1.4 + r * 4.6);
  float shear = snoise(vec3(q * 1.25, uTime * 0.05));
  float fine = snoise(vec3(q * 3.6 + shear * 1.1, uTime * 0.11));
  float filaments = smoothstep(-0.45, 0.75, shear * 0.65 + fine * 0.45);

  vec3 hot = vec3(1.0, 0.95, 0.79);
  vec3 gold = vec3(1.0, 0.56, 0.13);
  vec3 rust = vec3(0.72, 0.16, 0.025);
  vec3 color = mix(hot, gold, smoothstep(0.0, 0.45, r));
  color = mix(color, rust, smoothstep(0.38, 1.0, r));
  color *= 0.32 + filaments * 1.35;

  // Relativistic Doppler beaming: the approaching limb is brighter.
  float beaming = 0.55 + 0.75 * (0.5 + 0.5 * sin(vAngle + 1.15));
  color *= beaming;

  float innerGlow = exp(-r * 4.0) * 1.1;
  float edgeFade = smoothstep(0.0, 0.07, r) * smoothstep(1.0, 0.86, r);
  float alpha = clamp(edgeFade * (0.30 + filaments * 0.62), 0.0, 1.0);
  color = (color + hot * innerGlow) * uIntensity;
  gl_FragColor = astOutput(color, alpha);
}
`;

export const photonRingVertexShader = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SAFE_MATH}
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
}
`;

export const photonRingFragmentShader = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${SAFE_MATH}
uniform float uTime;
uniform float uIntensity;
varying vec2 vUv;
${SIMPLEX_3D}
void main() {
  #include <logdepthbuf_fragment>
  vec2 p = vUv * 2.0 - 1.0;
  float d = length(p);
  float angle = atan(p.y, p.x);

  // Photon sphere: a razor-thin Einstein ring around the shadow.
  float ring = exp(-astSq((d - 0.62) / 0.012));
  float innerRing = exp(-astSq((d - 0.535) / 0.007)) * 0.35;
  float lensGlow = exp(-astSq((d - 0.60) / 0.10)) * 0.20;

  // Asymmetric Doppler boost and turbulent shimmer across the photon ring.
  float doppler = 0.58 + 0.42 * (0.5 + 0.5 * cos(angle - 1.1));
  float shimmer = 0.76 + 0.24 * snoise(vec3(cos(angle) * 3.0, sin(angle) * 3.0, uTime * 0.07));
  float arcs = smoothstep(0.72, 0.98, snoise(vec3(cos(angle) * 8.0, sin(angle) * 8.0, uTime * 0.02))) * 0.15;

  float intensity = (ring * 2.6 + innerRing + lensGlow + arcs) * doppler * shimmer;
  vec3 color = mix(vec3(1.0, 0.55, 0.16), vec3(1.0, 0.92, 0.72), ring);
  float alpha = clamp(intensity, 0.0, 1.0) * smoothstep(0.12, 0.3, d);
  gl_FragColor = astOutput(color * intensity * uIntensity, alpha);
}
`;

/* ================================================================== *
 *  GPU star / point-sprite systems
 * ================================================================== */
export const starVertexShader = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SAFE_MATH}
attribute float aSize;
attribute vec3 aColor;
attribute float aTwinkle;
uniform float uTime;
uniform float uPixelRatio;
uniform float uSizeScale;
uniform float uTwinkleAmount;
uniform float uFade;
varying vec3 vColor;
varying float vBright;
varying float vChroma;
varying float vNear;
void main() {
  vColor = aColor;
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vec4 mvPosition = viewMatrix * worldPosition;
  gl_Position = projectionMatrix * mvPosition;
  float phase = uTime * (0.55 + aTwinkle * 2.1) + aTwinkle * 57.0;
  float twinkle = 1.0 + uTwinkleAmount * sin(phase);
  // Chromatic scintillation: atmospheric dispersion splits the scintillation
  // by a few thousandths of a magnitude, giving each star a living colour.
  vChroma = sin(phase * 0.63 + aTwinkle * 19.0);
  vBright = twinkle;
  // Never let a near-camera star fill the frame: clamp the sprite and fade it
  // out inside two world units, before additive overdraw can white out the view.
  float dist = max(-mvPosition.z, 0.5);
  vNear = astNearFade(dist);
  float size = aSize * uSizeScale * uPixelRatio * (240.0 / dist);
  gl_PointSize = clamp(size, 1.0, 24.0);
  #include <logdepthbuf_vertex>
}
`;

export const starFragmentShader = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${SAFE_MATH}
uniform float uFade;
uniform float uOpacity;
uniform float uSoftness;
varying vec3 vColor;
varying float vBright;
varying float vChroma;
varying float vNear;
void main() {
  #include <logdepthbuf_fragment>
  vec2 d = gl_PointCoord - 0.5;
  float r = length(d) * 2.0;
  if (r > 1.0) discard;
  float core = exp(-r * r * (14.0 - uSoftness * 8.0));
  float halo = exp(-r * r * (2.6 - uSoftness)) * 0.22;
  float alpha = clamp((core + halo) * uOpacity * uFade * 0.95 * vNear, 0.0, 1.0);
  vec3 chroma = vec3(1.0 + vChroma * 0.11, 1.0 - vChroma * 0.05, 1.0 + vChroma * 0.08);
  vec3 color = vColor * chroma * (core * 1.35 + halo * 0.7) * vBright;
  gl_FragColor = astOutput(color, alpha);
}
`;

export const starSpriteVertexShader = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SAFE_MATH}
uniform float uScale;
uniform float uPixelRatio;
varying vec2 vUv;
varying float vNear;
void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  // uScale is an angular tangent: keep named stars a constant angular size
  // so the local-neighbourhood chart stays legible at every zoom level.
  float depth = clamp(-mv.z, 0.05, 1.0e7);
  vNear = astNearFade(depth);
  mv.xy += position.xy * uScale * depth;
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}
`;

export const starSpriteFragmentShader = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${SAFE_MATH}
uniform vec3 uColor;
uniform float uIntensity;
uniform float uTime;
uniform float uSeed;
uniform float uRotate;
varying vec2 vUv;
varying float vNear;
void main() {
  #include <logdepthbuf_fragment>
  vec2 p = vUv * 2.0 - 1.0;
  float cr = cos(uRotate), sr = sin(uRotate);
  p = mat2(cr, -sr, sr, cr) * p;
  float r = length(p);
  float angle = atan(p.y, p.x);
  float core = exp(-r * r * 26.0) * 1.8;
  float glow = exp(-r * r * 3.2) * 0.22;
  float spikes = 0.0;
  for (int i = 0; i < 4; i++) {
    float a = float(i) * 0.785398 + angle * 2.0;
    // 64 rather than 180: the older exponent produced a spike narrower than a
    // pixel, so the four beacons read as plain blobs on normal displays.
    spikes += pow(clamp(abs(cos(a)), 0.0, 1.0), 64.0) * exp(-r * 3.0);
  }
  float twinkle = 0.92 + 0.08 * sin(uTime * 1.3 + uSeed);
  float alpha = clamp(core + glow + spikes * 0.42, 0.0, 1.0);
  vec3 color = uColor * (core + spikes * 0.55) + mix(uColor, vec3(1.0), 0.5) * glow;
  gl_FragColor = astOutput(color * uIntensity * twinkle, alpha * vNear);
}
`;

/* ================================================================== *
 *  Volumetric nebula sheets (3D-noise displaced, soft-edged)
 * ================================================================== */
export const nebulaVertexShader = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SAFE_MATH}
varying vec2 vUv;
varying vec3 vPosW;
void main() {
  vUv = uv;
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vPosW = worldPosition.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
  #include <logdepthbuf_vertex>
}
`;

export const nebulaFragmentShader = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${SAFE_MATH}
uniform float uTime;
uniform float uSeed;
uniform float uOpacity;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform vec3 uColorC;
varying vec2 vUv;
varying vec3 vPosW;
${NOISE_FULL}

// The nebula cards are large and heavily overdrawn, so they use tighter noise
// budgets than the full 6-octave field. Four + three octaves retain the
// filamentary shape at roughly half the per-fragment cost.
float nebulaFbm(vec3 p) {
  float f = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) {
    f += a * snoise(p);
    p *= 2.04;
    a *= 0.5;
  }
  return f;
}
float nebulaRidge(vec3 p) {
  float f = 0.0, a = 0.5;
  for (int i = 0; i < 3; i++) {
    f += a * (1.0 - abs(snoise(p)));
    p *= 2.06;
    a *= 0.5;
  }
  return f;
}

void main() {
  #include <logdepthbuf_fragment>
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  // Two FBM octaves drift on different clocks, so the gas shears rather than
  // sliding as a flat card. Period is minutes, not seconds: nebulae breathe.
  vec3 q = vec3(vUv * 3.1 + vec2(sin(uTime * 0.021 + uSeed), cos(uTime * 0.017 + uSeed)) * 0.08, uSeed + uTime * 0.026);
  float n = nebulaFbm(q) * 0.62 + nebulaFbm(q * 2.7 + 11.0 + uTime * 0.007) * 0.38;
  float detail = nebulaRidge(vec3(vUv * 7.0, uSeed * 1.7 + 3.0));
  // Distort the radial envelope with the same noise field, so the sheet ends
  // in torn filaments instead of a clean round card edge.
  float wobble = n * 0.26 + (detail - 0.5) * 0.16;
  float core = smoothstep(0.60, 0.02, r + wobble);
  float cloud = smoothstep(-0.05, 0.65, n + detail * 0.18) * pow(max(core, 0.0), 1.5);
  cloud *= smoothstep(1.0, 0.46, r);
  if (cloud < 0.004) discard;

  float ionization = pow(clamp(smoothstep(0.15, 0.95, detail + n * 0.5), 0.0, 1.0), 3.0);
  vec3 color = mix(uColorA, uColorB, clamp(n * 0.9 + 0.5, 0.0, 1.0));
  color = mix(color, uColorC, ionization * 0.8);
  color *= 0.45 + detail * 0.85;
  color *= 0.95 + 0.10 * sin(uTime * 0.16 + uSeed);

  // Embedded star-forming knots burn white-gold through the dust.
  float knots = smoothstep(0.80, 0.96, nebulaFbm(vec3(vUv * 12.0, uSeed * 3.0)));
  color += vec3(1.0, 0.83, 0.55) * knots * 2.2;

  float alpha = clamp(cloud * uOpacity, 0.0, 1.0);
  gl_FragColor = astOutput(color, alpha);
}
`;

/* ================================================================== *
 *  LIVING SUN — plasma prominence arcs
 * ================================================================== */
export const prominenceVertexShader = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SAFE_MATH}
varying vec2 vUv;
varying vec3 vPosW;
varying vec3 vNormalW;
void main() {
  vUv = uv;
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vPosW = worldPosition.xyz;
  vNormalW = astNormalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
  #include <logdepthbuf_vertex>
}
`;

export const prominenceFragmentShader = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${SAFE_MATH}
uniform float uTime;
uniform float uSeed;
uniform float uIntensity;
uniform vec3 uColorA;
uniform vec3 uColorB;
varying vec2 vUv;
varying vec3 vPosW;
varying vec3 vNormalW;
${SIMPLEX_3D}

void main() {
  #include <logdepthbuf_fragment>
  vec3 V = astNormalize(cameraPosition - vPosW);
  vec3 N = astNormalize(vNormalW);
  float facing = pow(clamp(1.0 - abs(dot(N, V)), 0.0, 1.0), 1.35);
  float flow = 0.58 + 0.42 * sin(vUv.x * 23.0 - uTime * 1.55 + uSeed * 7.0);
  float knots = smoothstep(-0.55, 0.75, snoise(vec3(vUv.x * 9.0 - uTime * 0.24, vUv.y * 4.0, uSeed)));
  float arcFade = smoothstep(0.0, 0.11, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
  float rim = 0.42 + facing * 0.9;
  vec3 color = mix(uColorA, uColorB, clamp(knots * 0.75 + facing * 0.35, 0.0, 1.0));
  float alpha = clamp(arcFade * (0.22 + flow * 0.42 + knots * 0.22) * rim * uIntensity, 0.0, 1.0);
  color *= 0.8 + flow * 0.7 + knots * 0.5;
  gl_FragColor = astOutput(color, alpha);
}
`;

/* ================================================================== *
 *  LIVING SUN — GPU solar-wind stream (6,000 particles)
 * ================================================================== */
export const solarWindVertexShader = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SAFE_MATH}
attribute vec3 aDirection;
attribute float aSeed;
attribute float aSpeed;
attribute float aSize;
uniform float uTime;
uniform float uPixelRatio;
uniform float uMinRadius;
uniform float uMaxRadius;
uniform float uOpacity;
varying float vAlpha;
varying vec3 vColor;
void main() {
  float life = fract(aSeed + uTime * aSpeed * 0.0125);
  float eased = pow(clamp(life, 0.0, 1.0), 0.82);
  float radius = mix(uMinRadius, uMaxRadius, eased);
  vec3 dir = astNormalize(aDirection);
  // Parker-spiral curl: angular deflection grows as the parcel travels out.
  float curl = (1.0 - life) * 1.35;
  float cs = cos(curl), sn = sin(curl);
  vec3 p = vec3(dir.x * cs - dir.z * sn, dir.y, dir.x * sn + dir.z * cs) * radius;
  vec4 worldPosition = modelMatrix * vec4(p, 1.0);
  vec4 mvPosition = viewMatrix * worldPosition;
  gl_Position = projectionMatrix * mvPosition;
  float near = smoothstep(0.0, 0.07, life);
  float far = smoothstep(1.0, 0.80, life);
  float dist = max(-mvPosition.z, 0.5);
  vAlpha = near * far * uOpacity * (0.42 + 0.58 * smoothstep(0.5, 0.0, life)) * astNearFade(dist);
  vColor = mix(vec3(1.0, 0.70, 0.28), vec3(0.52, 0.84, 1.0), fract(aSeed * 7.31));
  float size = aSize * uPixelRatio * (215.0 / dist) * (0.55 + life * 0.9);
  gl_PointSize = clamp(size, 1.0, 24.0);
  #include <logdepthbuf_vertex>
}
`;

export const solarWindFragmentShader = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${SAFE_MATH}
varying float vAlpha;
varying vec3 vColor;
void main() {
  #include <logdepthbuf_fragment>
  vec2 d = gl_PointCoord - 0.5;
  float r = length(d) * 2.0;
  if (r > 1.0) discard;
  float core = exp(-r * r * 11.0);
  float halo = exp(-r * r * 3.0) * 0.28;
  gl_FragColor = astOutput(vColor * (core * 1.6 + halo), (core + halo) * vAlpha);
}
`;

/* ================================================================== *
 *  HALLEY-TYPE COMET — dual ion / dust tails (GPU advected)
 * ================================================================== */
export const cometTailVertexShader = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SAFE_MATH}
attribute float aSeed;
attribute float aSpeed;
attribute float aSpread;
attribute float aSize;
uniform float uTime;
uniform float uPixelRatio;
uniform float uLength;
uniform float uSpread;
uniform float uBend;
varying float vAlpha;
varying float vMix;
void main() {
  float t = fract(aSeed + uTime * aSpeed);
  float spread = uSpread * pow(clamp(t, 0.0, 1.0), 0.68);
  float angle = aSeed * 6.2831853 + t * 2.4 + uTime * 0.18;
  vec3 p = position;
  p.y += t * uLength;
  p.x += cos(angle) * spread * aSpread + uBend * t * t;
  p.z += sin(angle) * spread * aSpread * 0.66;
  vec4 worldPosition = modelMatrix * vec4(p, 1.0);
  vec4 mvPosition = viewMatrix * worldPosition;
  gl_Position = projectionMatrix * mvPosition;
  vMix = clamp(t * 0.8 + aSeed * 0.2, 0.0, 1.0);
  float dist = max(-mvPosition.z, 0.5);
  vAlpha = smoothstep(0.0, 0.045, t) * smoothstep(1.0, 0.55, t) * (0.35 + 0.65 * fract(aSeed * 3.7)) * astNearFade(dist);
  float size = aSize * uPixelRatio * (150.0 / dist) * (0.4 + t * 0.8);
  gl_PointSize = clamp(size, 1.0, 24.0);
  #include <logdepthbuf_vertex>
}
`;

export const cometTailFragmentShader = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${SAFE_MATH}
uniform vec3 uColorA;
uniform vec3 uColorB;
varying float vAlpha;
varying float vMix;
void main() {
  #include <logdepthbuf_fragment>
  vec2 d = gl_PointCoord - 0.5;
  float r = length(d) * 2.0;
  if (r > 1.0) discard;
  float core = exp(-r * r * 9.0);
  float halo = exp(-r * r * 2.4) * 0.22;
  vec3 color = mix(uColorA, uColorB, vMix);
  gl_FragColor = astOutput(color * (core + halo * 0.6), (core + halo) * vAlpha);
}
`;

/* ================================================================== *
 *  EARTH — animated aurora crowns (polar ovals + curtain noise)
 * ================================================================== */
export const auroraVertexShader = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SAFE_MATH}
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vPosW;
void main() {
  vUv = uv;
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vPosW = worldPosition.xyz;
  vNormalW = astNormalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
  #include <logdepthbuf_vertex>
}
`;

export const auroraFragmentShader = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${SAFE_MATH}
uniform float uTime;
uniform float uIntensity;
uniform float uLatitude;
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vPosW;
${NOISE_FULL}
void main() {
  #include <logdepthbuf_fragment>
  float lat = abs(vPosW.y) / max(length(vPosW), 0.001);
  float pole = smoothstep(0.68, 0.995, lat);
  float latN = vUv.y;
  float lon = vUv.x * 6.2831853;
  float drift = uTime * 0.13;
  float n = fbm(vec3(cos(lon) * 3.2 + drift, sin(lon) * 3.2 - drift, latN * 6.0 + uTime * 0.05));
  float fine = ridged(vec3(cos(lon) * 9.0, sin(lon) * 9.0, latN * 13.0 + uTime * 0.22));
  float curtains = smoothstep(-0.30, 0.72, n + fine * 0.28 + 0.32 * sin(lon * 8.0 + uTime * 0.85));
  float oval = exp(-astSq((lat - 0.865) / 0.085));
  float inner = exp(-astSq((lat - 0.735) / 0.11)) * 0.42;
  float alpha = clamp((oval + inner) * pole * curtains * uIntensity, 0.0, 1.0);
  vec3 green = vec3(0.22, 1.0, 0.58);
  vec3 teal = vec3(0.28, 0.86, 1.0);
  vec3 violet = vec3(0.72, 0.34, 1.0);
  vec3 color = mix(green, teal, smoothstep(0.72, 0.88, lat));
  color = mix(color, violet, smoothstep(0.90, 1.0, lat) * 0.8);
  color *= 0.75 + fine * 0.7;
  color += vec3(0.55, 1.0, 0.72) * pow(clamp(curtains, 0.0, 1.0), 3.0) * 0.35;
  gl_FragColor = astOutput(color, alpha * 0.92);
}
`;

/* ================================================================== *
 *  MILKY WAY — differential rotation + H-II pulse
 * ================================================================== */
export const galaxyVertexShader = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SAFE_MATH}
attribute float aSize;
attribute vec3 aColor;
attribute float aTwinkle;
attribute float aKind;
uniform float uTime;
uniform float uPixelRatio;
uniform float uSizeScale;
uniform float uTwinkleAmount;
uniform float uSpin;
varying vec3 vColor;
varying float vBright;
varying float vPulse;
varying float vNear;
void main() {
  vColor = aColor;
  float r = length(position.xz);
  // Differential rotation: the bar and bulge complete a turn far faster
  // than the outer logarithmic arms (Ω ∝ 1/(1+r)).
  float omega = 0.072 / (0.55 + r * 0.145);
  float a = uTime * omega * uSpin;
  float c = cos(a), s = sin(a);
  vec3 p = position;
  p.xz = mat2(c, -s, s, c) * p.xz;
  vec4 worldPosition = modelMatrix * vec4(p, 1.0);
  vec4 mvPosition = viewMatrix * worldPosition;
  gl_Position = projectionMatrix * mvPosition;

  float hii = step(0.5, aKind);
  float pulse = mix(1.0, 0.78 + 0.44 * sin(uTime * 1.25 + aTwinkle * 41.0), hii);
  vPulse = pulse;
  float twinkle = 1.0 + uTwinkleAmount * sin(uTime * (0.65 + aTwinkle * 2.0) + aTwinkle * 48.0);
  vBright = twinkle;
  float dist = max(-mvPosition.z, 0.5);
  vNear = astNearFade(dist);
  float size = aSize * uSizeScale * uPixelRatio * (250.0 / dist);
  size *= mix(1.0, 1.35 + 0.3 * sin(uTime * 1.25 + aTwinkle * 41.0), hii);
  gl_PointSize = clamp(size, 1.0, 24.0);
  #include <logdepthbuf_vertex>
}
`;

export const galaxyFragmentShader = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${SAFE_MATH}
uniform float uOpacity;
uniform float uSoftness;
varying vec3 vColor;
varying float vBright;
varying float vPulse;
varying float vNear;
void main() {
  #include <logdepthbuf_fragment>
  vec2 d = gl_PointCoord - 0.5;
  float r = length(d) * 2.0;
  if (r > 1.0) discard;
  float core = exp(-r * r * (13.0 - uSoftness * 7.0));
  float halo = exp(-r * r * 2.8) * 0.28;
  float alpha = clamp((core + halo) * uOpacity * 0.92 * vNear, 0.0, 1.0);
  vec3 color = vColor * (core * 1.5 + halo * 0.72) * vBright * vPulse;
  gl_FragColor = astOutput(color, alpha);
}
`;

/* ================================================================== *
 *  SGR A* — twin polar relativistic jets
 * ================================================================== */
export const jetVertexShader = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SAFE_MATH}
varying vec2 vUv;
varying float vRadial;
uniform float uRadius;
void main() {
  vUv = uv;
  vRadial = length(position.xz) / max(uRadius, 0.001);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
}
`;

export const jetFragmentShader = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${SAFE_MATH}
uniform float uTime;
uniform float uIntensity;
varying vec2 vUv;
varying float vRadial;
${SIMPLEX_3D}
void main() {
  #include <logdepthbuf_fragment>
  float core = exp(-vRadial * vRadial * 4.2);
  float streak = 0.55 + 0.45 * sin(vUv.y * 30.0 - uTime * 3.4 + sin(vRadial * 9.0));
  float flicker = 0.75 + 0.25 * snoise(vec3(vRadial * 4.0, vUv.y * 8.0 - uTime * 0.55, 2.3));
  float fade = smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.38, vUv.y);
  // Keep the beams under the bloom threshold: a brighter core washed the whole
  // frame white (and could push a thermally limited GPU into a context reset).
  float alpha = clamp(core * fade * (0.30 + streak * 0.52) * flicker * uIntensity, 0.0, 1.0);
  vec3 color = mix(vec3(0.45, 0.60, 1.0), vec3(1.0, 0.97, 0.90), core);
  color += vec3(0.58, 0.28, 0.95) * (1.0 - core) * 0.34;
  gl_FragColor = astOutput(color * (0.74 + streak * 0.86), alpha);
}
`;

/* ================================================================== *
 *  DEEP-SPACE DUST — near-camera drifting parallax motes
 * ================================================================== */
export const cosmicDustVertexShader = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SAFE_MATH}
attribute float aSize;
attribute float aSeed;
attribute vec3 aColor;
uniform float uTime;
uniform float uPixelRatio;
uniform float uOpacity;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec3 p = position;
  p.x += sin(uTime * 0.055 + aSeed * 31.0) * 1.7;
  p.y += cos(uTime * 0.047 + aSeed * 23.0) * 1.15;
  p.z += sin(uTime * 0.036 + aSeed * 17.0) * 1.5;
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  float dist = max(-mvPosition.z, 0.5);
  gl_PointSize = clamp(aSize * uPixelRatio * (105.0 / dist), 1.0, 9.0);
  vColor = aColor;
  vAlpha = uOpacity * (0.30 + 0.70 * abs(sin(uTime * 0.11 + aSeed * 44.0))) * astNearFade(dist);
  #include <logdepthbuf_vertex>
}
`;

export const cosmicDustFragmentShader = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${SAFE_MATH}
varying vec3 vColor;
varying float vAlpha;
void main() {
  #include <logdepthbuf_fragment>
  vec2 d = gl_PointCoord - 0.5;
  float r = length(d) * 2.0;
  if (r > 1.0) discard;
  float glow = exp(-r * r * 5.5);
  gl_FragColor = astOutput(vColor * glow, glow * vAlpha);
}
`;

/* ================================================================== *
 *  COSMIC WEB — energy packets travelling down the filaments
 * ================================================================== */
export const webVertexShader = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SAFE_MATH}
attribute vec3 aColor;
attribute float aFlow;
attribute float aPhase;
uniform float uTime;
varying vec3 vColor;
varying float vGlow;
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  // Two counter-moving wave trains per strand: a luminous packet sweeps from
  // the low-density end toward the supercluster, then a second follows.
  float wave = sin((aFlow * 2.4 - uTime * 0.17 + aPhase) * 6.2831853);
  float packet = pow(max(0.0, wave), 9.0);
  float shimmer = 0.5 + 0.5 * sin(uTime * 0.55 + aPhase * 6.2831853);
  vGlow = 0.30 + packet * 2.6 + shimmer * 0.10;
  vColor = aColor;
  #include <logdepthbuf_vertex>
}
`;

export const webFragmentShader = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${SAFE_MATH}
uniform float uOpacity;
varying vec3 vColor;
varying float vGlow;
void main() {
  #include <logdepthbuf_fragment>
  vec3 color = vColor * vGlow;
  float alpha = clamp(0.16 + vGlow * 0.42, 0.0, 1.0) * uOpacity;
  gl_FragColor = astOutput(color, alpha);
}
`;

/* ================================================================== *
 *  Factory functions
 * ================================================================== */
export function createEarthMaterial(textures) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uDayMap: { value: textures.day },
      uNightMap: { value: textures.night },
      uNormalMap: { value: textures.normal },
      uSpecularMap: { value: textures.specular },
      uCloudMap: { value: textures.clouds },
      uSunDirection: { value: new THREE.Vector3(1, 0, 0) },
      uNightIntensity: { value: 2.15 },
      uSpecularIntensity: { value: 1.0 },
      uCloudShadow: { value: 0.26 },
      uRelief: { value: 1.0 },
      uTime: { value: 0 }
    },
    vertexShader: earthVertexShader,
    fragmentShader: earthFragmentShader
  });
}

export function createAtmosphereMaterial({ color = 0x4f9dff, intensity = 1.0, power = 3.0, opacity = 0.7, forwardScatter = 0.45 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uSunDirection: { value: new THREE.Vector3(1, 0, 0) },
      uIntensity: { value: intensity },
      uPower: { value: power },
      uOpacity: { value: opacity },
      uForwardScatter: { value: forwardScatter }
    },
    vertexShader: atmosphereVertexShader,
    fragmentShader: atmosphereFragmentShader,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.BackSide
  });
}

export function createSunMaterial(map, intensity = 1.35) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: map },
      uTime: { value: 0 },
      uIntensity: { value: intensity }
    },
    vertexShader: sunVertexShader,
    fragmentShader: sunFragmentShader
  });
}

export function createCoronaMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0.68 },
      uColor: { value: new THREE.Color(0xffd6a2) }
    },
    vertexShader: coronaVertexShader,
    fragmentShader: coronaFragmentShader,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
}

export function createRingMaterial(map, { tint = 0xd7c6a5, opacity = 1.0 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uRingMap: { value: map },
      uSunDirection: { value: new THREE.Vector3(1, 0, 0) },
      uPlanetCenter: { value: new THREE.Vector3() },
      uPlanetRadius: { value: 1 },
      uTint: { value: new THREE.Color(tint) },
      uOpacity: { value: opacity },
      uTime: { value: 0 }
    },
    vertexShader: ringVertexShader,
    fragmentShader: ringFragmentShader,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide
  });
}

export function createAccretionMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0.85 }
    },
    vertexShader: accretionVertexShader,
    fragmentShader: accretionFragmentShader,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });
}

export function createPhotonRingMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1.2 }
    },
    vertexShader: photonRingVertexShader,
    fragmentShader: photonRingFragmentShader,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });
}

/**
 * Generic GPU point material used by stars, Oort cloud, galaxy and filaments.
 */
export function createPointMaterial({
  opacity = 1.0,
  sizeScale = 1.0,
  pixelRatio = 1.0,
  twinkle = 0.25,
  softness = 0.35,
  additive = true,
  fade = 1.0
} = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: pixelRatio },
      uSizeScale: { value: sizeScale },
      uOpacity: { value: opacity },
      uTwinkleAmount: { value: twinkle },
      uSoftness: { value: softness },
      uFade: { value: fade }
    },
    vertexShader: starVertexShader,
    fragmentShader: starFragmentShader,
    transparent: true,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending
  });
}

export function createStarSpriteMaterial(color = 0xffffff, intensity = 1.0) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uIntensity: { value: intensity },
      uTime: { value: 0 },
      uSeed: { value: Math.random() * 100 },
      uScale: { value: 1 },
      uRotate: { value: 0 }
    },
    vertexShader: starSpriteVertexShader,
    fragmentShader: starSpriteFragmentShader,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
}

export function createNebulaMaterial({
  colorA = 0x2b6f8f, colorB = 0xb04a74, colorC = 0xffcf8a,
  seed = 0, opacity = 0.5
} = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSeed: { value: seed },
      uOpacity: { value: opacity },
      uColorA: { value: new THREE.Color(colorA) },
      uColorB: { value: new THREE.Color(colorB) },
      uColorC: { value: new THREE.Color(colorC) }
    },
    vertexShader: nebulaVertexShader,
    fragmentShader: nebulaFragmentShader,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });
}

/* ================================================================== *
 *  Living-cosmos materials
 * ================================================================== */
export function createProminenceMaterial(seed = 0, intensity = 0.95) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSeed: { value: seed },
      uIntensity: { value: intensity },
      uColorA: { value: new THREE.Color(0xff6a1e) },
      uColorB: { value: new THREE.Color(0xffd47a) }
    },
    vertexShader: prominenceVertexShader,
    fragmentShader: prominenceFragmentShader,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });
}

export function createSolarWindMaterial({
  pixelRatio = 1, minRadius = 9, maxRadius = 1320, opacity = 0.72
} = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: pixelRatio },
      uMinRadius: { value: minRadius },
      uMaxRadius: { value: maxRadius },
      uOpacity: { value: opacity }
    },
    vertexShader: solarWindVertexShader,
    fragmentShader: solarWindFragmentShader,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
}

export function createCometTailMaterial({
  pixelRatio = 1, length = 18, spread = 1.8, bend = 0,
  colorA = 0x66c8ff, colorB = 0xbfe8ff, opacity = 0.9
} = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: pixelRatio },
      uLength: { value: length },
      uSpread: { value: spread },
      uBend: { value: bend },
      uColorA: { value: new THREE.Color(colorA) },
      uColorB: { value: new THREE.Color(colorB) },
      uOpacity: { value: opacity }
    },
    vertexShader: cometTailVertexShader,
    fragmentShader: cometTailFragmentShader,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
}

export function createAuroraMaterial(intensity = 0.9) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: intensity }
    },
    vertexShader: auroraVertexShader,
    fragmentShader: auroraFragmentShader,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.FrontSide
  });
}

export function createGalaxyMaterial({
  pixelRatio = 1, opacity = 0.94, sizeScale = 1.6, twinkle = 0.22, softness = 0.25, spin = 1
} = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: pixelRatio },
      uSizeScale: { value: sizeScale },
      uOpacity: { value: opacity },
      uTwinkleAmount: { value: twinkle },
      uSoftness: { value: softness },
      uSpin: { value: spin }
    },
    vertexShader: galaxyVertexShader,
    fragmentShader: galaxyFragmentShader,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
}

export function createJetMaterial({ radius = 1.2, intensity = 0.9 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: intensity },
      uRadius: { value: radius }
    },
    vertexShader: jetVertexShader,
    fragmentShader: jetFragmentShader,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  });
}

export function createDustMaterial({ pixelRatio = 1, opacity = 0.4 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: pixelRatio },
      uOpacity: { value: opacity }
    },
    vertexShader: cosmicDustVertexShader,
    fragmentShader: cosmicDustFragmentShader,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
}

export function createWebMaterial({ opacity = 0.55 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: opacity }
    },
    vertexShader: webVertexShader,
    fragmentShader: webFragmentShader,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
}

/**
 * Ring/disk geometry laid out in the local XZ plane with radial UVs.
 * `aRadial` is 0 at the inner edge and 1 at the outer edge; the Saturn
 * albedo strip is 8192 × 500 px, so it must be sampled radially.
 */
export function createAnnulusGeometry(inner, outer, segments = 256, rings = 6) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const radials = [];
  const angles = [];
  const indices = [];

  for (let j = 0; j <= rings; j++) {
    const t = j / rings;
    const r = inner + (outer - inner) * t;
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      positions.push(Math.cos(a) * r, 0, Math.sin(a) * r);
      normals.push(0, 1, 0);
      uvs.push(t, 0.5);
      radials.push(t);
      angles.push(a);
    }
  }
  for (let j = 0; j < rings; j++) {
    for (let i = 0; i < segments; i++) {
      const a = j * (segments + 1) + i;
      const b = a + segments + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aRadial', new THREE.Float32BufferAttribute(radials, 1));
  geo.setAttribute('aAngle', new THREE.Float32BufferAttribute(angles, 1));
  geo.setIndex(indices);
  return geo;
}

/** Convert a blackbody temperature (K) to an approximate sRGB display color. */
export function blackbodyColor(tempK) {
  const t = Math.max(1000, Math.min(40000, tempK)) / 100;
  let r, g, b;
  if (t <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(t) - 161.1195681661;
    b = t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  } else {
    r = 329.698727446 * Math.pow(t - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(t - 60, -0.0755148492);
    b = 255;
  }
  return new THREE.Color(
    Math.min(255, Math.max(0, r)) / 255,
    Math.min(255, Math.max(0, g)) / 255,
    Math.min(255, Math.max(0, b)) / 255
  );
}

export const shaderCount = 29;
