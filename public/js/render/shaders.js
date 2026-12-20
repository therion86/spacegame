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
varying vec3 vSunObj;
uniform vec3 uSun;
#ifdef RELIEF
attribute vec3 aLand;   // Geländemodell: Höhe 0..1, Steigung, Stadtdichte
varying vec3 vLand;
#endif
void main(){
#ifdef RELIEF
  vLand = aLand;
#endif
  vObj = position;
  vSunObj = vec3(dot(modelMatrix[0].xyz, uSun), dot(modelMatrix[1].xyz, uSun), dot(modelMatrix[2].xyz, uSun));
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
uniform float uSettleKind[8]; // 0 = Landstadt, 1 = Seestadt
uniform float uMarine;        // 0..1 Ausweichen aufs Meer (wenig Land)
uniform float uDomes;         // 1 = lebensfeindlich → Kuppelstädte
uniform float uArid;          // 1 = Solarparks statt Felder
uniform float uIceWorld;      // 1 = Eis ist bebaubar
uniform float uStyle;         // Siedlungsstil: 0 = Standard, 1 = realistisch (Terraner)
uniform float uPaint;         // 1 = Städte und Lichter aufmalen (Vorschaubilder), 0 = Städte stehen als 3D-Modelle
uniform vec3 uSun, uSunColor;
uniform float uPollution;
varying vec3 vObj;
varying vec3 vWorldPos;
varying vec3 vNormalW;
varying vec3 vSunObj;
#ifdef RELIEF
varying vec3 vLand;
#endif
${NOISE}

// Zellmuster (Abstand zum nächsten Zellpunkt) für Kuppeln
vec3 hash33(vec3 p){
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}
float cellDist(vec3 p){
  vec3 i = floor(p), f = fract(p);
  float d = 8.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 g = vec3(float(x), float(y), float(z));
    vec3 o = hash33(i + g) * 0.8 + 0.1;
    d = min(d, length(g + o - f));
  }
  return d;
}

// Verstreute Orte: je Zelle höchstens ein Ort, vorhanden mit Wahrscheinlichkeit prob,
// Helligkeit fällt gaußförmig vom Ortskern ab (rad = Radius in Zellbreiten).
float towns(vec3 x, float prob, float rad){
  vec3 i = floor(x), f = fract(x);
  float v = 0.0;
  for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) for (int c = -1; c <= 1; c++) {
    vec3 g = vec3(float(a), float(b), float(c));
    vec3 k = hash33(i + g + 17.31);
    if (k.z > prob) continue;
    vec3 d = g + hash33(i + g) * 0.8 + 0.1 - f;
    float size = 0.35 + 0.65 * k.x * k.x;
    float rr = rad * (0.5 + size);
    v = max(v, size * exp(-dot(d, d) / (rr * rr)));
  }
  return v;
}

// Hochhäuser: x = Dach, y = Schatten (vom Turm weg, Länge len·Höhe in Zellbreiten), z = Flugwarnlicht
vec3 towers(vec3 x, float prob, vec3 away, float len, float t){
  vec3 i = floor(x), f = fract(x);
  float roof = 0.0, shade = 0.0, beacon = 0.0;
  for (int u = -1; u <= 1; u++) for (int v = -1; v <= 1; v++) for (int w = -1; w <= 1; w++) {
    vec3 g = vec3(float(u), float(v), float(w));
    vec3 k = hash33(i + g + 41.7);
    if (k.z > prob) continue;
    vec3 d = f - (g + hash33(i + g + 5.3) * 0.6 + 0.2);
    float hgt = 0.3 + 0.7 * k.x;
    float r = 0.14 + 0.12 * k.y;
    roof = max(roof, smoothstep(r, r * 0.6, length(d)));
    float along = dot(d, away);
    float across = length(d - away * along);
    float L = min(len * hgt, 1.4);
    shade = max(shade, smoothstep(r, r * 0.5, across) * step(0.0, along) * smoothstep(L, L * 0.6, along));
    if (k.x > 0.6) beacon = max(beacon, (smoothstep(0.07, 0.0, length(d)) + exp(-dot(d, d) / 0.012) * 0.45) * step(0.62, fract(t * 0.45 + k.y * 7.0)));
  }
  return vec3(roof, shade * (1.0 - roof), beacon);
}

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
  #ifdef RELIEF
  float NdL = dot(normalize(vWorldPos), L);   // Tag und Nacht nach Lage auf der Kugel, nicht nach Hangneigung
  #else
  float NdL = dot(N, L);
  #endif

  vec3 albedo;
  float h = 0.0;          // Höhenfeld für Bump-Mapping
  float water = 0.0;      // 1 = Wasserfläche
  float emissive = 0.0;
  vec3 emissiveColor = vec3(0.0);
  float bump = 0.0;
  float urban = 0.0;      // bebaute Fläche
  float roads = 0.0;      // Verkehrswege zwischen den Städten
  float density = 1.0;    // großräumige Schwankung der Lichtdichte
  float core = 0.0;       // Innenstädte der gegründeten Städte (realistischer Stil)
  float lightT = -1.0;    // Nachtlicht im realistischen Stil (−1 = Standardlichter)
  float bridges = 0.0;    // Brücken zwischen Seeplattformen
  vec2 traffic = vec2(0.0); // fließender Nachtverkehr: x = Scheinwerfer (weiß), y = Rücklichter (rot)
  float seaCore = 0.0;    // dichte Plattformmitte (Hochhäuser)
  float towerLit = 0.0;   // Hochhausdächer (nachts Fensterlicht)
  float beacon = 0.0;     // rote Flugwarnlichter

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
#ifdef RELIEF
      // Höhen werden felsig, steile Hänge zeigen Gestein
      t = clamp(t + vLand.x * 0.45, 0.0, 1.0);
      albedo = mix(ramp(t), mix(cHigh, cMid, 0.35), smoothstep(0.3, 0.75, vLand.y + snoise(p * 60.0) * 0.12) * 0.8);
#else
      albedo = ramp(t);
#endif
      // Feuchte Regionen grüner/dunkler, trockene heller
      albedo = mix(albedo, albedo * vec3(0.85, 1.0, 0.85), smoothstep(0.1, 0.5, moisture) * 0.35 * (1.0 - t));
      albedo = mix(albedo, albedo * vec3(1.15, 1.05, 0.9), smoothstep(-0.1, -0.5, moisture) * 0.3);
      bump = h - uSea;   // an der Küste 0 wie das Wasser, sonst entstünde eine gestrichelte Kante
    }
    if (uMode == 2) {
      // Krater: Ringstrukturen aus Rausch-Schwellen
      float c1 = snoise(p * 7.0 + uOffset);
      float c2 = snoise(p * 17.0 - uOffset);
      float crater = smoothstep(0.55, 0.6, c1) - smoothstep(0.62, 0.7, c1) * 0.6;
      crater += (smoothstep(0.6, 0.64, c2) - smoothstep(0.66, 0.74, c2) * 0.7) * 0.6;
      albedo *= 1.0 + crater * 0.35 * uCraters;
      #ifndef RELIEF
      bump += crater * 0.2 * uCraters;   // im Geländemodell sind die Krater echte Geometrie
      #endif
    }
    // Polkappen & Höhenschnee
    float iceEdge = 1.0 - uIce * 0.85 + fbm(p * 6.0 + uOffset, 3, 0.5) * 0.08;
    float ice = smoothstep(iceEdge, iceEdge + 0.04, lat) * step(0.001, uIce);
    float snow = smoothstep(0.85, 0.95, (h - uSea) * 1.6) * step(uTemp, 290.0);
#ifdef RELIEF
    snow = max(snow, smoothstep(0.62, 0.8, vLand.x + snoise(p * 45.0) * 0.06) * step(uTemp, 290.0) * step(200.0, uTemp));
#endif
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
    if (uInhabited > 0.5 && uPaint < 0.5) {
      // Städte sind Modelle (colonyLand.js): Der Boden zeigt nur befestigten Grund und Felder
      float altG = clamp((h - max(uSea, -0.45)) / max(0.05, 1.0 - max(uSea, -0.45)) * 1.6, 0.0, 1.0);
      float ground = (1.0 - water) * (1.0 - ice) * (1.0 - smoothstep(0.0, 0.1, emissive)), farmland = 0.0, paved = 0.0;
      for (int i = 0; i < 8; i++) {
        vec4 s = uSettle[i];
        if (uDev < s.w) continue;
        float r = (0.03 + 0.19 * clamp((uDev - s.w) / 0.45, 0.0, 1.0)) * (i == 0 ? 1.3 : 1.0);
        farmland = max(farmland, smoothstep(r * 3.4, r, length(p - s.xyz)));
      }
      #ifdef RELIEF
      paved = vLand.z * ground;
      ground *= smoothstep(0.4, 0.15, vLand.x) * smoothstep(0.5, 0.25, vLand.y);
      #endif
      albedo = mix(albedo, mix(albedo, vec3(0.3, 0.29, 0.27), 0.6), paved * (0.6 + 0.4 * snoise(p * 90.0 + uOffset)));
      if (uArid < 0.5 && uDomes < 0.5) {
        vec3 ch = hash33(floor(p * 170.0 + uOffset + snoise(p * 18.0 + uOffset) * 0.6) + 3.7);
        vec3 crop = ch.x < 0.38 ? vec3(0.3, 0.4, 0.16) : (ch.x < 0.66 ? vec3(0.56, 0.5, 0.27) : (ch.x < 0.84 ? vec3(0.43, 0.36, 0.23) : vec3(0.22, 0.32, 0.14)));
        float warm = step(235.0, uTemp) * step(uTemp, 330.0);
        albedo = mix(albedo, crop * (0.82 + ch.y * 0.3), farmland * (1.0 - paved) * ground * warm * smoothstep(0.5, 0.1, altG) * step(0.22, ch.z) * smoothstep(0.04, 0.2, uDev) * 0.5);
      }
    } else if (uInhabited > 0.5) {
      // Höhe über Grund: ohne Meer (Meeresspiegel −1) zählt ein Normalniveau, sonst wären ganze Welten „Gipfel“
      float base = max(uSea, -0.45);
      float altT = clamp((h - base) / max(0.05, 1.0 - base) * 1.6, 0.0, 1.0);
      float onIce = ice * (1.0 - uIceWorld);   // Polkappen nur auf Eiswelten bebaubar
      float buildable = (1.0 - water) * (1.0 - onIce) * smoothstep(0.9, 0.6, altT);
      float jit = fbm(p * 11.0 + uOffset * 1.7, 3, 0.55);
      float reach = 0.0;  // Umland: Felder und Straßen
      float seaUrban = 0.0;
      for (int i = 0; i < 8; i++) {
        vec4 s = uSettle[i];
        if (uDev < s.w) continue;
        float g = clamp((uDev - s.w) / 0.45, 0.0, 1.0);
        float r = (0.03 + 0.19 * g) * (i == 0 ? 1.3 : 1.0);
        float d = length(p - s.xyz) + jit * r * 0.6;
        float m = smoothstep(r, r * 0.2, d);
        if (uSettleKind[i] > 0.5) seaUrban = max(seaUrban, m * 0.9);
        else {
          urban = max(urban, m);
          core = max(core, exp(-d * d / (r * r * 0.025)) * (i == 0 ? 1.0 : 0.75));
        }
        reach = max(reach, smoothstep(r * 3.4, r, d));
      }
      float sprawl = clamp((uDev - 0.5) / 0.5, 0.0, 1.0);
      float field = fbm(p * 4.5 + uOffset * 0.7, 3, 0.5);
      urban = max(urban, smoothstep(0.3 - sprawl * 0.75, 0.42 - sprawl * 0.75, field + jit * 0.3) * sprawl * mix(1.0, 0.55, uStyle));
      density = 0.45 + 0.55 * smoothstep(-0.35, 0.45, field + jit * 0.6);
      reach = max(reach, sprawl);
      urban *= buildable * mix(0.7, 1.0, smoothstep(0.35, 0.0, altT));

      // Auf dem Wasser: Seestädte, ab Stufe ~4 Landgewinnung im Flachwasser vor den Küsten,
      // auf Wasserwelten in späten Stufen schwimmende Arkologien auch auf offener See
      float openWater = water * (1.0 - ice);
      float shallow = smoothstep(0.14, 0.0, uSea - h);
      float reclaim = clamp((uDev - 0.4) / 0.4, 0.0, 1.0);
      seaUrban = max(seaUrban, shallow * reach * reclaim * mix(0.45, 0.85, uMarine));
      if (uMarine * sprawl > 0.01) {
        // einzelne Arkologie-Inseln auf offener See statt flächiger Decks
        float arc = towns(p * 7.0 + uOffset * 0.5, uMarine * sprawl * 0.75, 0.34);
        seaUrban = max(seaUrban, smoothstep(0.08, 0.45, arc + jit * 0.3) * 0.9);
      }
      seaUrban *= openWater;

      // Tagseite: Felder bzw. Solarparks im Umland, Beton oder Kuppeln, Straßen
      float hab = step(235.0, uTemp) * step(uTemp, 330.0) * (1.0 - uDomes);
      float patchN = snoise(p * 75.0 + uOffset * 3.0);
      float around = reach * (1.0 - urban) * buildable;
      if (uArid > 0.5) {
        float rows = step(0.45, fract(dot(p, vec3(0.8, 0.2, 0.55)) * 420.0));
        vec3 solar = mix(vec3(0.07, 0.1, 0.17), vec3(0.2, 0.24, 0.3), rows);
        albedo = mix(albedo, solar, around * step(0.15, patchN) * smoothstep(0.1, 0.3, uDev) * 0.85);
      } else if (uStyle > 0.5) {
        // Terraner: Flickenteppich aus Feldern in Grün-, Oliv- und Ockertönen, bevorzugt im Tiefland
        vec3 ch = hash33(floor(p * 170.0 + uOffset + snoise(p * 18.0 + uOffset) * 0.6) + 3.7);
        vec3 crop = ch.x < 0.38 ? vec3(0.3, 0.4, 0.16) : (ch.x < 0.66 ? vec3(0.56, 0.5, 0.27) : (ch.x < 0.84 ? vec3(0.43, 0.36, 0.23) : vec3(0.22, 0.32, 0.14)));
        crop *= 0.82 + ch.y * 0.3;
        float lowland = smoothstep(0.5, 0.1, altT);
        albedo = mix(albedo, crop, around * hab * lowland * step(0.22, ch.z) * smoothstep(0.04, 0.2, uDev) * 0.5);
      } else {
        vec3 farm = mix(vec3(0.58, 0.52, 0.27), vec3(0.3, 0.42, 0.17), step(0.0, patchN));
        albedo = mix(albedo, farm, around * hab * 0.4);
      }
      if (uDomes > 0.5) {
        // Kuppelstädte: einzelne Glaskuppeln mit hellem Rand statt offener Bebauung
        float cd = cellDist(p * 70.0 + uOffset);
        float dome = smoothstep(0.42, 0.34, cd);
        float rim = smoothstep(0.3, 0.36, cd) * smoothstep(0.46, 0.4, cd);
        albedo = mix(albedo, mix(vec3(0.12, 0.17, 0.24), vec3(0.8, 0.88, 0.95), rim), urban * dome * 0.9);
        albedo = mix(albedo, vec3(0.3, 0.32, 0.34), urban * (1.0 - dome) * 0.25);
        urban *= mix(0.25, 1.0, dome);
      } else if (uStyle > 0.5) {
        // Terraner: gedämpftes Grau-Beige mit grünen Vororten; aus dem Orbit fallen nur die Kerne auf
        float blocks = snoise(p * 240.0 + uOffset) * 0.5 + 0.5;
        vec3 cityC = mix(vec3(0.33, 0.32, 0.3), vec3(0.52, 0.49, 0.44), blocks);
        float green = smoothstep(0.0, 0.6, snoise(p * 150.0 - uOffset * 1.3));
        cityC = mix(cityC, vec3(0.27, 0.32, 0.22), green * 0.45 * (1.0 - core));
        albedo = mix(albedo, cityC, clamp(core * 0.8 + urban * 0.35, 0.0, 0.85) * buildable);
      } else {
        float blocks = snoise(p * 240.0 + uOffset) * 0.5 + 0.5;
        vec3 concrete = mix(vec3(0.24, 0.24, 0.25), vec3(0.56, 0.55, 0.52), blocks * density);
        float streets = smoothstep(0.9, 0.97, 1.0 - abs(snoise(p * 95.0 - uOffset)));
        concrete *= 1.0 - streets * 0.45;
        albedo = mix(albedo, concrete, urban * 0.72);
      }
      // Plattformen: runde Schwimmdecks um zufällige Ankerpunkte; zur Stadtmitte hin größer,
      // bis sie zu zusammenhängenden Flächen verschmelzen. Hell gerandet, dazwischen offenes Wasser.
      if (seaUrban > 0.01) {
        float rad = mix(0.22, 0.44, seaUrban);
        float cdS = cellDist(p * 60.0 + uOffset * 2.0);
        float pad = smoothstep(rad, rad - 0.04, cdS) * smoothstep(0.03, 0.15, seaUrban);
        // Brücken: zwei geschwungene Dammnetze verbinden die Plattformen, sobald die Seestadt zusammenwächst
        float b1 = 1.0 - abs(snoise(p * 38.0 + uOffset * 2.0));
        float b2 = 1.0 - abs(snoise(p * 61.0 - uOffset * 1.7));
        bridges = max(smoothstep(0.955, 0.985, b1), smoothstep(0.975, 0.993, b2) * 0.6) * (1.0 - pad) * smoothstep(0.08, 0.25, seaUrban);
        seaCore = pad * smoothstep(0.45, 0.85, seaUrban);
        float rimS = pad * smoothstep(rad - 0.08, rad - 0.02, cdS);
        float roofs = snoise(p * 420.0 + uOffset) * 0.5 + 0.5;
        vec3 deck = mix(vec3(0.38, 0.42, 0.46), vec3(0.55, 0.58, 0.6), roofs);
        deck = mix(deck, vec3(0.3, 0.42, 0.3), smoothstep(0.65, 0.85, roofs) * 0.6);   // Dachgärten
        deck = mix(deck, vec3(0.82, 0.85, 0.88), rimS);
        albedo = mix(albedo, deck, pad * 0.92);
        albedo = mix(albedo, vec3(0.62, 0.64, 0.66), bridges * 0.85);
        water *= (1.0 - pad) * (1.0 - bridges);
        urban = max(urban, pad * mix(0.55, 1.0, seaUrban));
      }

      // Hochhäuser in Innenstädten und dichten Plattformmitten: helle Glasdächer mit Schatten, die zur
      // Tag-Nacht-Grenze hin länger werden; nachts Fensterlicht und rot blinkende Flugwarnlichter
      float towerZone = max(core * buildable * (1.0 - uDomes), seaCore) * smoothstep(0.12, 0.35, uDev);
      if (towerZone > 0.05) {
        vec3 sunO = normalize(vSunObj);
        float elev = dot(p, sunO);
        vec3 sunT = sunO - p * elev;
        float st = length(sunT);
        sunT = st > 1e-4 ? sunT / st : vec3(0.0);
        float shadowLen = clamp(sqrt(max(0.0, 1.0 - elev * elev)) / max(elev, 0.1), 0.0, 8.0) * 0.35;
        vec3 tw = towers(p * 55.0 + uOffset * 3.0, smoothstep(0.05, 0.6, towerZone) * (0.3 + uDev * 0.5), -sunT, shadowLen, uTime);
        albedo = mix(albedo, vec3(0.74, 0.78, 0.82), tw.x * 0.9);
        albedo *= 1.0 - tw.y * 0.65 * step(0.0, elev);
        towerLit = tw.x;
        beacon = tw.z;
      }
      float lane = 1.0 - abs(snoise(p * 26.0 + uOffset * 2.3));
      roads = smoothstep(0.965, 0.992, lane) * reach * buildable * smoothstep(0.18, 0.35, uDev);
      albedo = mix(albedo, vec3(0.3, 0.3, 0.3), roads * 0.45 * (1.0 - uStyle));

      if (uStyle > 0.5 && uDomes < 0.5) {
        // Terraner: Nachtlichter wie aus dem Orbit – helle Kerne, verstreute Klein- und Dörfer
        // (dichter an Küsten und im Tiefland), Autobahnen als Lichterketten zwischen den Städten
        float coastNear = smoothstep(0.2, 0.0, h - uSea) * (1.0 - water);
        float lowland = smoothstep(0.55, 0.1, altT);
        float pop = buildable * clamp(reach * (0.2 + 0.4 * lowland + 0.45 * coastNear) * smoothstep(0.0, 0.15, uDev) + urban * 0.8, 0.0, 1.0);
        float town = 0.0, village = 0.0;
        if (pop > 0.01) {
          town = towns(p * 40.0 + uOffset, pop * 0.85, 0.1);
          village = towns(p * 115.0 - uOffset, pop, 0.13);
        }
        float hw = smoothstep(0.972, 0.994, lane) * reach * buildable * smoothstep(0.12, 0.3, uDev);
        hw *= 0.3 + 0.7 * smoothstep(0.1, 0.7, snoise(p * 420.0 + uOffset));
        if (hw > 0.002) {
          // Fließender Verkehr: Die Autobahn ist die Nulllinie des Rauschens n. Ihre Richtung ist
          // senkrecht zum Gradienten; die Seite (Vorzeichen von n) bestimmt die Fahrtrichtung.
          // Nur auf Autobahnpixeln gerechnet (drei zusätzliche Rauschaufrufe).
          vec3 q = p * 26.0 + uOffset * 2.3;
          float n0 = snoise(q);
          const float e = 0.01;
          vec3 g = vec3(snoise(q + vec3(e, 0.0, 0.0)), snoise(q + vec3(0.0, e, 0.0)), snoise(q + vec3(0.0, 0.0, e))) - n0;
          vec3 tdir = normalize(cross(normalize(p), g) + 1e-6);
          float side = n0 >= 0.0 ? 1.0 : -1.0;
          float a = dot(q, tdir) * 14.0 * side - uTime * (0.7 + 0.25 * uDev);
          float slot = floor(a);
          float car = smoothstep(0.35, 0.9, fract(a)) * step(0.45 - 0.25 * uDev, hash33(vec3(slot, side, floor(q.x * 3.0))).x);
          float flow = hw * car * (0.6 + 0.6 * uDev);
          traffic = side > 0.0 ? vec2(flow, 0.0) : vec2(0.0, flow);
          hw *= 0.55; // ruhiges Grundlicht der Straßenbeleuchtung
        }
        float sparkle = smoothstep(0.1, 0.85, snoise(p * 160.0 + uOffset)) * 0.6 + smoothstep(0.4, 0.95, snoise(p * 330.0 - uOffset)) * 0.6;
        lightT = core * buildable * (0.45 + sparkle * 0.7) + urban * density * (0.04 + sparkle * 0.42) * (0.8 + uDev * 0.7) + town * 1.0 + village * 0.5 + hw * 0.75;
        albedo = mix(albedo, vec3(0.42, 0.4, 0.37), town * buildable * 0.25);
        roads = 0.0;
      }
    }
  }

  // ---------------- Bump-Mapping über Oberflächengradienten (Bildschirmableitungen)
  vec3 Nb = N;
  if (uMode != 1) {
    vec3 dpdx = dFdx(vWorldPos), dpdy = dFdy(vWorldPos);
    float dhx = dFdx(bump), dhy = dFdy(bump);
    // Steigung begrenzen: An Küsten springt die Höhe, aus der Nähe entstünden sonst schwarze Punkte
    float mx = length(dpdx) * 40.0, my = length(dpdy) * 40.0;
    dhx = clamp(dhx, -mx, mx); dhy = clamp(dhy, -my, my);
    vec3 r1 = cross(dpdy, N), r2 = cross(N, dpdx);
    float det = dot(dpdx, r1);
    vec3 grad = sign(det) * (dhx * r1 + dhy * r2);
    Nb = normalize(abs(det) * N - 0.012 * grad);
  }

  // ---------------- Beleuchtung
  float diff = max(dot(Nb, L), 0.0);
  #ifdef RELIEF
  diff *= smoothstep(-0.08, 0.1, NdL);        // die Nachtseite liegt im Planetenschatten
  #endif
  float wrap = clamp((NdL + 0.12) / 1.12, 0.0, 1.0);
  float lit = mix(diff, wrap, 0.25 * uAtm);
  vec3 color = albedo * uSunColor * lit;
  color += albedo * 0.018; // Restlicht
  #ifdef RELIEF
  color += albedo * vec3(0.03, 0.04, 0.062) * (0.6 + 0.4 * dot(Nb, normalize(vWorldPos))) * (1.0 - smoothstep(-0.12, 0.2, NdL)); // Mondlicht
  #endif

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
  if (lightT >= 0.0) {
    // Realistischer Stil: Natriumgelb, Innenstädte und späte Stufen weißer (LED)
    vec3 lc = mix(vec3(1.0, 0.68, 0.32), vec3(1.0, 0.93, 0.82), clamp(smoothstep(0.45, 1.0, uDev) * 0.6 + core * 0.3, 0.0, 1.0));
    color += lc * lightT * night * 0.9;
  } else if (urban + roads > 0.001) {
    float dots = smoothstep(0.2, 0.8, snoise(p * 140.0 + uOffset)) + smoothstep(0.5, 0.9, snoise(p * 300.0 - uOffset)) * 0.7;
    float streetsN = smoothstep(0.88, 0.97, 1.0 - abs(snoise(p * 95.0 - uOffset)));
    float glow = urban * density * (0.12 + dots * 0.7 + streetsN * 0.5) + urban * urban * urban * density * 0.35 + roads * 0.55;
    vec3 lc = mix(vec3(1.0, 0.64, 0.28), vec3(0.98, 0.9, 0.8), smoothstep(0.35, 0.9, uDev));
    color += lc * glow * night * (0.95 + uDev * 0.35);
  }

  // Brücken als Lichterketten, Hochhausfenster, rot blinkende Flugwarnlichter
  float beadsB = 0.45 + 0.55 * smoothstep(0.0, 0.6, snoise(p * 520.0 + uOffset));
  color += vec3(1.0, 0.85, 0.6) * (bridges * beadsB * 0.7 + towerLit * 0.5) * night;
  color += vec3(1.0, 0.1, 0.06) * beacon * (0.5 + night * 3.0);
  // Nachtverkehr der Terraner: Scheinwerfer in die eine, Rücklichter in die andere Richtung
  color += (vec3(1.0, 0.96, 0.88) * traffic.x + vec3(1.0, 0.18, 0.08) * 0.75 * traffic.y) * night * 2.4;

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
uniform vec4 uClear; // Richtung des Kolonieviertels, Stärke der Lichtung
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
  a *= 1.0 - uClear.w * smoothstep(0.955, 0.988, dot(p, uClear.xyz));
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
