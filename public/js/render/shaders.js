// GLSL-Shader des Planetenrenderers.
//
// Simplex-Noise 3D nach Ian McEwan / Stefan Gustavson (Ashima Arts),
// veröffentlicht unter der MIT-Lizenz: https://github.com/ashima/webgl-noise

export const NOISE = /* glsl */`
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+10.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0);
  const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy));
  vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);
  vec3 l=1.0-g;
  vec3 i1=min(g.xyz,l.zxy);
  vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;
  vec3 x2=x0-i2+C.yyy;
  vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857;
  vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z);
  vec4 x_=floor(j*ns.z);
  vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy;
  vec4 y=y_*ns.x+ns.yyyy;
  vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);
  vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0;
  vec4 s1=floor(b1)*2.0+1.0;
  vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;
  vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);
  vec3 p1=vec3(a0.zw,h.y);
  vec3 p2=vec3(a1.xy,h.z);
  vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(0.5-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);
  m=m*m;
  return 105.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}
float fbm(vec3 p, int oct, float rough){
  float a=0.5, f=1.0, s=0.0, n=0.0;
  for(int i=0;i<8;i++){
    if(i>=oct) break;
    s+=a*snoise(p*f); n+=a; a*=rough; f*=2.03;
  }
  return s/n;
}
float ridged(vec3 p, int oct){
  float a=0.5, f=1.0, s=0.0, n=0.0;
  for(int i=0;i<8;i++){
    if(i>=oct) break;
    float r=1.0-abs(snoise(p*f));
    s+=a*r*r; n+=a; a*=0.5; f*=2.1;
  }
  return s/n;
}
`;

export const PLANET_VERT = /* glsl */`
varying vec3 vObj;
varying vec3 vWorldPos;
varying vec3 vNormalW;
void main(){
  vObj = position;
  vec4 wp = modelMatrix * vec4(position,1.0);
  vWorldPos = wp.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const PLANET_FRAG = /* glsl */`
precision highp float;
uniform int uMode;            // 0 Gesteinsplanet, 1 Gasriese, 2 Ödland/Krater
uniform int uOctaves;
uniform vec3 uOffset;
uniform float uScale, uRough, uMountain, uSea, uIce, uLava, uGlow, uCraters;
uniform vec3 cDeep, cShallow, cLow, cMid, cHigh, cPeak, cLava, cAtm;
uniform vec3 cB1, cB2, cB3, cB4;
uniform float uBands, uTurb;
uniform vec4 uStorm;          // lat, lon, size, aktiv
uniform float uAtm, uTemp, uTime;
uniform vec4 uSettle[8];      // Siedlungen: Richtung (Objektraum) + Gründungsschwelle
uniform float uDev;           // Entwicklung 0 (Außenposten) … 1 (Ökumenopolis)
uniform float uInhabited;     // 1 = von einem Volk bewohnt
uniform vec3 uSun, uSunColor;
uniform float uPollution;
varying vec3 vObj;
varying vec3 vWorldPos;
varying vec3 vNormalW;
${NOISE}

vec3 ramp(float t){
  vec3 c = mix(cLow, cMid, smoothstep(0.0, 0.35, t));
  c = mix(c, cHigh, smoothstep(0.35, 0.7, t));
  return mix(c, cPeak, smoothstep(0.78, 0.98, t));
}

void main(){
  vec3 p = normalize(vObj);
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 L = normalize(uSun);
  float NdL = dot(N, L);

  vec3 albedo;
  float h = 0.0;          // Höhenfeld für Bump-Mapping
  float water = 0.0;      // 1 = Wasserfläche
  float emissive = 0.0;
  vec3 emissiveColor = vec3(0.0);
  float bump = 0.0;
  float urban = 0.0;      // bebaute Fläche
  float roads = 0.0;      // Verkehrswege zwischen den Städten
  float density = 1.0;    // großräumige Schwankung der Lichtdichte

  if (uMode == 1) {
    // ---------------- Gasriese: Bänder, Turbulenz, Sturm
    vec3 q = p + uOffset * 0.01;
    float warp = fbm(vec3(q.x * 2.0, q.y * 6.0, q.z * 2.0) + uOffset, 5, 0.55) * uTurb;
    float streak = fbm(vec3(q.x * 4.0 + uTime * 0.002, q.y * 38.0, q.z * 4.0) + uOffset, 4, 0.5);
    float lat = p.y + warp * 0.12 + streak * 0.015;
    float b = sin(lat * uBands * 3.14159) * 0.5 + 0.5;
    float b2 = sin(lat * uBands * 1.37 + 1.7) * 0.5 + 0.5;
    albedo = mix(cB1, cB2, smoothstep(0.25, 0.75, b));
    albedo = mix(albedo, cB3, smoothstep(0.6, 0.95, b2) * 0.6);
    albedo = mix(albedo, cB4, smoothstep(0.7, 1.0, abs(p.y)) * 0.55);
    albedo *= 0.9 + streak * 0.25;
    if (uStorm.w > 0.5) {
      vec3 sc = vec3(cos(uStorm.x) * cos(uStorm.y), sin(uStorm.x), cos(uStorm.x) * sin(uStorm.y));
      vec3 d = p - sc;
      float e = length(vec2(length(d.xz) * 0.55, d.y)) / uStorm.z;
      float swirl = fbm(d * 18.0 + uOffset, 3, 0.5);
      float s = smoothstep(1.0, 0.2, e + swirl * 0.15);
      albedo = mix(albedo, mix(cB4, vec3(0.85, 0.45, 0.3), 0.35), s * 0.85);
    }
    h = streak * 0.15;
  } else {
    // ---------------- Gesteinsplaneten
    vec3 q = p * uScale + uOffset;
    float n = fbm(q, uOctaves, uRough);
    float r = ridged(q * 1.9 + 7.3, max(3, uOctaves - 2));
    float landMask = smoothstep(uSea - 0.02, uSea + 0.25, n);
    h = n + r * uMountain * 0.35 * landMask;
    float moisture = fbm(q * 1.6 + 31.7, 4, 0.5);
    float lat = abs(p.y);

    if (h < uSea) {
      water = 1.0;
      float depth = clamp((uSea - h) / 0.35, 0.0, 1.0);
      albedo = mix(cShallow, cDeep, smoothstep(0.0, 0.6, depth));
      bump = 0.0;
    } else {
      float t = clamp((h - uSea) / max(0.05, 1.0 - uSea) * 1.6, 0.0, 1.0);
      albedo = ramp(t);
      // Feuchte Regionen grüner/dunkler, trockene heller
      albedo = mix(albedo, albedo * vec3(0.85, 1.0, 0.85), smoothstep(0.1, 0.5, moisture) * 0.35 * (1.0 - t));
      albedo = mix(albedo, albedo * vec3(1.15, 1.05, 0.9), smoothstep(-0.1, -0.5, moisture) * 0.3);
      bump = h;
    }
    if (uMode == 2) {
      // Krater: Ringstrukturen aus Rausch-Schwellen
      float c1 = snoise(p * 7.0 + uOffset);
      float c2 = snoise(p * 17.0 - uOffset);
      float crater = smoothstep(0.55, 0.6, c1) - smoothstep(0.62, 0.7, c1) * 0.6;
      crater += (smoothstep(0.6, 0.64, c2) - smoothstep(0.66, 0.74, c2) * 0.7) * 0.6;
      albedo *= 1.0 + crater * 0.35 * uCraters;
      bump += crater * 0.2 * uCraters;
    }
    // Polkappen & Höhenschnee
    float iceEdge = 1.0 - uIce * 0.85 + fbm(p * 6.0 + uOffset, 3, 0.5) * 0.08;
    float ice = smoothstep(iceEdge, iceEdge + 0.04, lat) * step(0.001, uIce);
    float snow = smoothstep(0.85, 0.95, (h - uSea) * 1.6) * step(uTemp, 290.0);
    albedo = mix(albedo, vec3(0.93, 0.96, 1.0), max(ice, snow * 0.8));
    water *= 1.0 - ice;
    // Lava in Spalten und Senken
    if (uLava > 0.0) {
      float crack = ridged(q * 3.2 + 3.0, 4);
      float lavaMask = smoothstep(0.82 - uLava * 0.12, 0.95, crack) * (1.0 - landMask * 0.5);
      lavaMask = max(lavaMask, (1.0 - step(uSea, h)) * uLava);
      albedo = mix(albedo, cLava * 0.6, lavaMask);
      water *= 1.0 - lavaMask;
      emissive += lavaMask * uGlow;
      emissiveColor = cLava;
    }
    // Umweltverschmutzung: gräuliche Tönung
    albedo = mix(albedo, albedo * vec3(0.78, 0.74, 0.66), uPollution);

    // Besiedlung: Städte wachsen um ihre Gründungsorte, späte Stufen überziehen das Land
    if (uInhabited > 0.5) {
      float altT = clamp((h - uSea) / max(0.05, 1.0 - uSea) * 1.6, 0.0, 1.0);
      float buildable = (1.0 - water) * (1.0 - ice) * smoothstep(0.9, 0.6, altT);
      float jit = fbm(p * 11.0 + uOffset * 1.7, 3, 0.55);
      float reach = 0.0;  // Umland: Felder und Straßen
      for (int i = 0; i < 8; i++) {
        vec4 s = uSettle[i];
        if (uDev < s.w) continue;
        float g = clamp((uDev - s.w) / 0.45, 0.0, 1.0);
        float r = (0.03 + 0.19 * g) * (i == 0 ? 1.3 : 1.0);
        float d = length(p - s.xyz) + jit * r * 0.6;
        urban = max(urban, smoothstep(r, r * 0.2, d));
        reach = max(reach, smoothstep(r * 3.4, r, d));
      }
      float sprawl = clamp((uDev - 0.5) / 0.5, 0.0, 1.0);
      float field = fbm(p * 4.5 + uOffset * 0.7, 3, 0.5);
      urban = max(urban, smoothstep(0.3 - sprawl * 0.75, 0.42 - sprawl * 0.75, field + jit * 0.3) * sprawl);
      density = 0.45 + 0.55 * smoothstep(-0.35, 0.45, field + jit * 0.6);
      reach = max(reach, sprawl);
      urban *= buildable * mix(0.7, 1.0, smoothstep(0.35, 0.0, altT));

      // Tagseite: Felder im Umland (nur bei lebensfreundlichen Temperaturen), Beton, Straßen
      float hab = step(235.0, uTemp) * step(uTemp, 330.0);
      float patchN = snoise(p * 75.0 + uOffset * 3.0);
      vec3 farm = mix(vec3(0.58, 0.52, 0.27), vec3(0.3, 0.42, 0.17), step(0.0, patchN));
      albedo = mix(albedo, farm, reach * (1.0 - urban) * buildable * hab * 0.4);
      float blocks = snoise(p * 240.0 + uOffset) * 0.5 + 0.5;
      vec3 concrete = mix(vec3(0.24, 0.24, 0.25), vec3(0.56, 0.55, 0.52), blocks * density);
      float streets = smoothstep(0.9, 0.97, 1.0 - abs(snoise(p * 95.0 - uOffset)));
      concrete *= 1.0 - streets * 0.45;
      albedo = mix(albedo, concrete, urban * 0.72);
      float lane = 1.0 - abs(snoise(p * 26.0 + uOffset * 2.3));
      roads = smoothstep(0.965, 0.992, lane) * reach * buildable * smoothstep(0.18, 0.35, uDev);
      albedo = mix(albedo, vec3(0.3, 0.3, 0.3), roads * 0.45);
    }
  }

  // ---------------- Bump-Mapping über Oberflächengradienten (Bildschirmableitungen)
  vec3 Nb = N;
  if (uMode != 1) {
    vec3 dpdx = dFdx(vWorldPos), dpdy = dFdy(vWorldPos);
    float dhx = dFdx(bump), dhy = dFdy(bump);
    vec3 r1 = cross(dpdy, N), r2 = cross(N, dpdx);
    float det = dot(dpdx, r1);
    vec3 grad = sign(det) * (dhx * r1 + dhy * r2);
    Nb = normalize(abs(det) * N - 0.012 * grad);
  }

  // ---------------- Beleuchtung
  float diff = max(dot(Nb, L), 0.0);
  float wrap = clamp((NdL + 0.12) / 1.12, 0.0, 1.0);
  float lit = mix(diff, wrap, 0.25 * uAtm);
  vec3 color = albedo * uSunColor * lit;
  color += albedo * 0.018; // Restlicht

  // Ozeanreflexion (Blinn-Phong) + Fresnel
  if (water > 0.5) {
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 90.0) * 0.9 + pow(max(dot(N, H), 0.0), 12.0) * 0.08;
    float fres = pow(1.0 - max(dot(N, V), 0.0), 5.0);
    color += uSunColor * spec * smoothstep(-0.05, 0.2, NdL);
    color += cAtm * fres * 0.25 * smoothstep(-0.1, 0.4, NdL);
  }

  // Stadtlichter auf der Nachtseite: Natriumorange in jungen Kolonien, weißes LED-Licht später
  float night = 1.0 - smoothstep(-0.12, 0.12, NdL);
  if (urban + roads > 0.001) {
    float dots = smoothstep(0.2, 0.8, snoise(p * 140.0 + uOffset)) + smoothstep(0.5, 0.9, snoise(p * 300.0 - uOffset)) * 0.7;
    float streetsN = smoothstep(0.88, 0.97, 1.0 - abs(snoise(p * 95.0 - uOffset)));
    float glow = urban * density * (0.12 + dots * 0.7 + streetsN * 0.5) + urban * urban * urban * density * 0.35 + roads * 0.55;
    vec3 lc = mix(vec3(1.0, 0.64, 0.28), vec3(0.98, 0.9, 0.8), smoothstep(0.35, 0.9, uDev));
    color += lc * glow * night * (0.95 + uDev * 0.35);
  }

  // Emission (Lava, Kristalle)
  color += emissiveColor * emissive * (0.35 + night * 0.9);

  // Atmosphärischer Saum auf der Oberfläche
  float rim = pow(1.0 - max(dot(N, V), 0.0), 2.5);
  float sunRim = smoothstep(-0.3, 0.5, NdL);
  vec3 sunset = mix(cAtm, vec3(1.0, 0.55, 0.3), smoothstep(0.25, 0.0, abs(NdL)) * 0.6);
  color += sunset * rim * uAtm * sunRim * 0.9;
  color = mix(color, cAtm * lit, uAtm * 0.08);

  // Tonemapping (Reinhard) + Gamma
  color = color / (1.0 + color * 0.35);
  gl_FragColor = vec4(pow(max(color, 0.0), vec3(1.0 / 1.9)), 1.0);
}
`;

export const CLOUD_FRAG = /* glsl */`
precision highp float;
uniform vec3 uOffset, cCloud, uSun;
uniform float uCoverage, uScale, uTime;
uniform int uOctaves;
varying vec3 vObj;
varying vec3 vWorldPos;
varying vec3 vNormalW;
${NOISE}
void main(){
  vec3 p = normalize(vObj);
  vec3 q = p * uScale + uOffset + vec3(uTime * 0.004, 0.0, uTime * 0.002);
  float warp = fbm(q * 0.6, 3, 0.5);
  float n = fbm(q + warp * 0.6, uOctaves, 0.55);
  float t = mix(0.55, -0.45, uCoverage);
  float a = smoothstep(t, t + 0.32, n);
  a *= 0.92;
  vec3 N = normalize(vNormalW);
  float NdL = dot(N, normalize(uSun));
  float lit = clamp((NdL + 0.15) / 1.15, 0.0, 1.0);
  vec3 col = cCloud * (0.04 + lit * 1.05);
  col = col / (1.0 + col * 0.35);
  gl_FragColor = vec4(pow(col, vec3(1.0 / 1.9)), a * smoothstep(-0.35, 0.1, NdL) * 0.95 + a * 0.05);
}
`;

export const ATMO_VERT = /* glsl */`
varying vec3 vNormalV;
varying vec3 vNormalW;
void main(){
  vNormalV = normalize(normalMatrix * normal);
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const ATMO_FRAG = /* glsl */`
precision highp float;
uniform vec3 cAtm, uSun;
uniform float uStrength, uLimbZ;
varying vec3 vNormalV;
varying vec3 vNormalW;
void main(){
  // Rückseiten der Hülle: z der Normalen läuft von −uLimbZ (Planetenrand) bis 0 (Hüllenrand)
  float k = clamp(-vNormalV.z / uLimbZ, 0.0, 1.0);
  float i = pow(k, 2.4) * 1.1;
  float NdL = dot(normalize(vNormalW), normalize(uSun));
  float day = smoothstep(-0.45, 0.35, NdL);
  vec3 col = mix(cAtm, vec3(1.0, 0.6, 0.35), smoothstep(0.3, -0.1, NdL) * 0.5 * day);
  // Additiv geblendet (SRC_ALPHA, ONE): Intensität steckt im Alpha, damit schwache Randpixel
  // den transparenten Canvas nicht deckend schwarz übermalen.
  float I = i * day * uStrength * 1.6;
  gl_FragColor = vec4(col * max(1.0, I), clamp(I, 0.0, 1.0));
}
`;

export const RING_VERT = /* glsl */`
varying vec3 vLocal;
varying vec3 vWorldPos;
void main(){
  vLocal = position;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const RING_FRAG = /* glsl */`
precision highp float;
uniform float uInner, uOuter, uOpacity, uBands, uSeed;
uniform vec3 cRing, uSun, uPlanetPos;
uniform float uPlanetRadius;
varying vec3 vLocal;
varying vec3 vWorldPos;
float hash(float n){ return fract(sin(n) * 43758.5453123); }
float noise1(float x){ float i = floor(x); float f = fract(x); return mix(hash(i + uSeed), hash(i + 1.0 + uSeed), smoothstep(0.0, 1.0, f)); }
void main(){
  float r = length(vLocal.xy);
  float t = (r - uInner) / (uOuter - uInner);
  if (t < 0.0 || t > 1.0) discard;
  float bands = noise1(t * uBands * 6.0) * 0.6 + noise1(t * uBands * 23.0) * 0.4;
  float gap = smoothstep(0.02, 0.06, abs(t - 0.62)) ;
  float edge = smoothstep(0.0, 0.06, t) * smoothstep(1.0, 0.9, t);
  float a = uOpacity * bands * edge * mix(0.35, 1.0, gap);
  // Planetenschatten auf dem Ring
  vec3 L = normalize(uSun);
  vec3 d = vWorldPos - uPlanetPos;
  float along = dot(d, L);
  float perp = length(d - along * L);
  float shadow = (along < 0.0 && perp < uPlanetRadius) ? 0.12 : 1.0;
  vec3 col = cRing * (0.25 + 0.95 * shadow) * (0.75 + bands * 0.5);
  col = col / (1.0 + col * 0.35);
  gl_FragColor = vec4(pow(col, vec3(1.0 / 1.9)), a);
}
`;
