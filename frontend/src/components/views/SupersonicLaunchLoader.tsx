'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';

interface SupersonicLaunchLoaderProps {
  isVisible: boolean;
  onComplete: () => void;
}

declare global {
  interface Window {
    AetherLoader?: {
      setProgress: (p: number) => void;
      complete: () => void;
      reset: () => void;
    };
  }
}

const CYCLE_DURATION_MS = 6500;
const NOMINAL_LOAD_SECONDS = 4.2;
const COMPLETE_HOLD_MS = 450;
const EXIT_DURATION_MS = 580;
const MAX_SPARKS = 95;
const SPARK_FLOATS = 9; // x0, y0, x1, y1, halfW, r, g, b, alpha
const NOZZLE_OFFSETS = [-0.375, -0.19, 0.19, 0.375] as const;
const SPARK_PALETTE_RGB: readonly [number, number, number][] = [
  [1.0, 0.992, 0.973], // #FFFDF8
  [1.0, 0.878, 0.62], // #FFE09E
  [1.0, 0.761, 0.278], // #FFC247
  [1.0, 0.533, 0.149], // #FF8826
  [0.71, 0.62, 1.0], // #B59EFF
];

const LOAD_STAGES = [
  { at: 0.0, label: 'LOADING ASSETS' },
  { at: 0.34, label: 'COMPILING SHADERS' },
  { at: 0.68, label: 'SYNCING TELEMETRY' },
  { at: 1.0, label: 'SYSTEMS NOMINAL' },
] as const;

const PASS1_VS_SOURCE = `#version 300 es
  in vec2 aPos;
  void main() {
    gl_Position = vec4(aPos, 0.0, 1.0);
  }
`;

// Pass 1: Calibrated optical sky, concave shockwave, flares, plasma core, and gated FBM smoke
const PASS1_FS_SOURCE = `#version 300 es
  precision highp float;

  uniform vec2 uResolution;
  uniform float uTailY;
  uniform float uTime;
  uniform float uDissolve;
  uniform float uCraftSpan;
  uniform float uAltitude;

  out vec4 fragColor;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  float hash11(float p) {
    p = fract(p * 0.1031);
    p *= p + 33.33;
    p *= p + p;
    return fract(p);
  }

  float noise1D(float x) {
    float i = floor(x);
    float f = fract(x);
    float u = f * f * (3.0 - 2.0 * f);
    return mix(hash11(i), hash11(i + 1.0), u);
  }

  float noise2D(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash12(i);
    float b = hash12(i + vec2(1.0, 0.0));
    float c = hash12(i + vec2(0.0, 1.0));
    float d = hash12(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float val = 0.0;
    float amp = 0.52;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 5; i++) {
      val += amp * noise2D(p);
      p = rot * p * 2.04 + vec2(13.7, 7.3);
      amp *= 0.49;
    }
    return val;
  }

  float wOuter(float dy) {
    float t = max(dy, 0.0);
    return 0.032 + 1.48 * pow(t, 1.42);
  }

  float dwOuter(float dy) {
    float t = max(dy, 1e-5);
    return 1.48 * 1.42 * pow(t, 0.42);
  }

  float d2wOuter(float dy) {
    float t = max(dy, 1e-4);
    return 1.48 * 1.42 * 0.42 * pow(t, -0.58);
  }

  float signedPerpDistOuter(float x, float dy) {
    float t = clamp(max(dy, 0.0), 0.0, 2.2);
    for (int i = 0; i < 6; i++) {
      float wt = wOuter(t);
      float dwt = dwOuter(t);
      float d2wt = d2wOuter(t);
      float rx = wt - x;
      float ry = t - dy;
      float f = rx * dwt + ry;
      float fp = dwt * dwt + rx * d2wt + 1.0;
      t = clamp(t - f / max(fp, 0.25), 0.0, 2.2);
    }
    float cx = wOuter(t);
    float dist = length(vec2(x - cx, dy - t));
    float side = (dy < 0.0) ? 1.0 : ((x >= wOuter(dy)) ? 1.0 : -1.0);
    return side * dist;
  }

  void main() {
    vec2 uv = vec2(gl_FragCoord.x / uResolution.x, 1.0 - (gl_FragCoord.y / uResolution.y));
    float aspect = uResolution.x / uResolution.y;

    float signedX = (uv.x - 0.5) * aspect;
    float x = abs(signedX);
    float dy = uv.y - uTailY;
    float dyPos = max(dy, 0.0);

    // 1. Upper Cobalt Sky (#0538B8 -> #0B4ED6 -> #135EE8)
    vec3 skyTop   = vec3(0.0196, 0.2196, 0.7216);
    vec3 skyMid   = vec3(0.0431, 0.3059, 0.8392);
    vec3 skyLower = vec3(0.0745, 0.3686, 0.9098);
    vec3 skyLum   = vec3(0.1451, 0.4471, 0.9608);

    float skyT = clamp(uv.y, 0.0, 1.0);
    vec3 skyCol = skyT < 0.52
      ? mix(skyTop, skyMid, smoothstep(0.0, 0.52, skyT))
      : mix(skyMid, skyLower, smoothstep(0.52, 1.0, skyT));

    float skyVapor = fbm(vec2(signedX * 2.1, uv.y * 3.4 - uTime * 0.16));
    skyCol += vec3(0.016, 0.034, 0.072) * smoothstep(0.46, 0.86, skyVapor) * (1.0 - uv.y * 0.45);

    vec3 spaceTop = vec3(0.006, 0.030, 0.150);
    float spaceMask = uAltitude * (1.0 - smoothstep(0.0, 0.92, uv.y));
    skyCol = mix(skyCol, spaceTop, spaceMask * 0.78);

    vec2 starUv = vec2(signedX, uv.y - uAltitude * 0.55) * 140.0;
    vec2 starCell = floor(starUv);
    vec2 starF = fract(starUv) - 0.5;
    float starSeed = hash12(starCell);
    vec2 starJit = vec2(hash12(starCell + 7.13), hash12(starCell + 3.71)) - 0.5;
    float starCore = smoothstep(0.16, 0.0, length(starF - starJit * 0.6));
    float twinkle = 0.55 + 0.45 * sin(uTime * (2.0 + starSeed * 5.0) + starSeed * 60.0);
    float starOn = step(0.982, starSeed);
    skyCol += vec3(0.86, 0.90, 1.0) * starCore * starOn * twinkle * spaceMask * 0.9;

    // 2. Concave shockwave & gated volumetric smoke
    float localW = wOuter(dyPos);
    float sSigned = signedX / max(localW, 0.028);
    float sAbs = abs(sSigned);

    float dOut = signedPerpDistOuter(x, dy);
    float haloWidth = mix(0.018, 0.064, pow(clamp(dyPos, 0.0, 1.35), 0.88));
    float shockWallWidth = mix(0.028, 0.105, pow(clamp(dyPos, 0.0, 1.35), 0.90));
    float maxTurbOffset = 0.006 * smoothstep(0.04, 0.45, dyPos);

    vec3 col = skyCol;

    if (dOut <= haloWidth + maxTurbOffset) {
      float edgeEddy = fbm(vec2(dyPos * 14.0 - uTime * 4.3, sSigned * 7.5)) - 0.5;
      float dOutTurb = dOut + edgeEddy * 0.010 * smoothstep(0.04, 0.45, dyPos);

      float advectionY = dyPos * 4.7 - uTime * 3.5;
      vec2 smokeCoord = vec2(sSigned * 3.1, advectionY);

      if (dOutTurb > 0.0) {
        float h = clamp(1.0 - dOutTurb / haloWidth, 0.0, 1.0);
        float hSmooth = h * h * (3.0 - 2.0 * h);

        vec3 cIceCerulean = vec3(0.4941, 0.6980, 0.9804);
        vec3 cPearlCrest  = vec3(0.9804, 0.9569, 0.9333);

        vec3 haloCol = mix(skyCol, skyLum, smoothstep(0.0, 0.36, hSmooth));
        haloCol = mix(haloCol, cIceCerulean, smoothstep(0.28, 0.74, hSmooth));
        haloCol = mix(haloCol, cPearlCrest, smoothstep(0.70, 1.0, hSmooth));

        if (hSmooth > 0.001 && dyPos > 0.06) {
          vec2 warp1 = vec2(
            fbm(smokeCoord * 1.15 + vec2(0.0, uTime * 0.68)),
            fbm(smokeCoord * 1.15 + vec2(5.2, -uTime * 0.88))
          );
          float smokeFine = fbm(smokeCoord * 4.4 - 1.25 * warp1 + vec2(0.0, -uTime * 2.3));
          float outerVapor = smoothstep(0.50, 0.90, smokeFine) * smoothstep(0.0, 0.76, hSmooth) * smoothstep(0.06, 0.35, dyPos);
          haloCol = mix(haloCol, vec3(0.86, 0.91, 1.0), outerVapor * 0.30);
        }

        col = mix(skyCol, haloCol, uDissolve);
      } else {
        vec2 warp1 = vec2(
          fbm(smokeCoord * 1.15 + vec2(0.0, uTime * 0.68)),
          fbm(smokeCoord * 1.15 + vec2(5.2, -uTime * 0.88))
        );
        vec2 warp2 = vec2(
          fbm(smokeCoord * 2.1 + 1.65 * warp1 + vec2(1.7, -uTime * 1.35)),
          fbm(smokeCoord * 2.1 + 1.65 * warp1 + vec2(8.3, -uTime * 1.75))
        );

        float smokeLarge = fbm(smokeCoord * 1.35 + 1.85 * warp2);
        float smokeFine  = fbm(smokeCoord * 4.4 - 1.25 * warp1 + vec2(0.0, -uTime * 2.3));
        float smokeDensity = clamp(smokeLarge * 0.68 + smokeFine * 0.42 - 0.15, 0.0, 1.0);

        float depthFromShock = -dOutTurb;
        float uShock = clamp(depthFromShock / shockWallWidth, 0.0, 1.0);

        vec3 cPearlCrest = vec3(0.9804, 0.9569, 0.9333);
        vec3 cLilacRose  = vec3(0.9020, 0.7765, 0.8549);
        vec3 cSaffron    = vec3(0.9608, 0.6980, 0.2118);
        vec3 cTangerine  = vec3(0.9098, 0.3961, 0.0706);
        vec3 cCrimson    = vec3(0.5216, 0.0863, 0.0157);
        vec3 cOxblood    = vec3(0.1686, 0.0157, 0.0039);
        vec3 cVelvetBlk  = vec3(0.0118, 0.0078, 0.0157);

        vec3 shockBandCol;
        if (uShock < 0.16) {
          shockBandCol = mix(cPearlCrest, cLilacRose, smoothstep(0.0, 0.16, uShock));
        } else if (uShock < 0.38) {
          shockBandCol = mix(cLilacRose, cSaffron, smoothstep(0.16, 0.38, uShock));
        } else if (uShock < 0.62) {
          shockBandCol = mix(cSaffron, cTangerine, smoothstep(0.38, 0.62, uShock));
        } else if (uShock < 0.80) {
          shockBandCol = mix(cTangerine, cCrimson, smoothstep(0.62, 0.80, uShock));
        } else if (uShock < 0.93) {
          shockBandCol = mix(cCrimson, cOxblood, smoothstep(0.80, 0.93, uShock));
        } else {
          shockBandCol = mix(cOxblood, cVelvetBlk, smoothstep(0.93, 1.0, uShock));
        }

        float radialAngle = signedX / max(dyPos, 0.016);
        float rayCoord = mix(sSigned * 1.15, radialAngle * 2.1, 0.38);

        float beam1 = sin(rayCoord * 26.0 + sin(uTime * 5.8) * 0.12) * 0.5 + 0.5;
        float beam2 = sin(rayCoord * 58.0 - 1.1) * 0.5 + 0.5;
        float beam3 = noise1D(rayCoord * 34.0 + 19.4);
        float beam4 = noise1D(rayCoord * 88.0 - 7.2 + uTime * 1.1);

        float broadFlare = pow(beam1 * 0.52 + beam3 * 0.48, 1.24);
        float fineRay    = pow(beam2 * 0.45 + beam4 * 0.55, 1.62);
        float rawRayIntensity = clamp(broadFlare * 0.78 + fineRay * 0.52, 0.0, 1.15);

        float smokeChannel = mix(0.42, 1.18, 1.0 - smokeDensity * 0.66);
        float rayIntensity = rawRayIntensity * smokeChannel;

        vec3 cRoyalCobalt  = vec3(0.0667, 0.2980, 0.8784);
        vec3 cBrightCobalt = vec3(0.1765, 0.4392, 1.0000);
        vec3 cPearlFil     = vec3(0.9569, 0.9686, 1.0000);
        vec3 cVioletAmeth  = vec3(0.4941, 0.3098, 0.8784);
        vec3 cLilacAmeth   = vec3(0.6824, 0.5412, 0.9686);
        vec3 cChampagne    = vec3(0.9882, 0.9216, 0.8314);
        vec3 cApricotGold  = vec3(0.9725, 0.7216, 0.3765);
        vec3 cBurntTang    = vec3(0.9020, 0.3922, 0.0784);
        vec3 cRustCrimson  = vec3(0.5412, 0.1020, 0.0196);

        vec3 flareColor;
        if (sAbs < 0.18) {
          float t = sAbs / 0.18;
          vec3 blueStreak = mix(cRoyalCobalt, cBrightCobalt, beam2);
          float interlace = smoothstep(0.32, 0.74, beam3 * 0.65 + beam2 * 0.35);
          flareColor = mix(blueStreak, cPearlFil, interlace * 0.76);
          flareColor = mix(flareColor, cLilacAmeth, t * 0.22);
        } else if (sAbs < 0.42) {
          float t = (sAbs - 0.18) / 0.24;
          vec3 violetStream = mix(cVioletAmeth, cLilacAmeth, beam1);
          vec3 champStream  = mix(cChampagne, cApricotGold, beam2 * 0.45);
          float interlace = smoothstep(0.28, 0.72, beam3 * 0.55 + (1.0 - beam2) * 0.45);
          flareColor = mix(violetStream, champStream, interlace * (0.48 + 0.34 * t));
        } else {
          float t = clamp((sAbs - 0.42) / 0.58, 0.0, 1.0);
          vec3 innerWarm = mix(cApricotGold, cBurntTang, smoothstep(0.0, 0.55, t));
          vec3 outerFire = mix(cBurntTang, cRustCrimson, smoothstep(0.35, 0.88, t));
          float striation = smoothstep(0.30, 0.78, beam1 * 0.6 + beam4 * 0.4);
          flareColor = mix(innerWarm, outerFire, striation * (0.45 + 0.55 * t));
        }

        float longFade = mix(1.08, 0.54, smoothstep(0.05, 1.25, dyPos));

        vec3 smokeUnderGlow = mix(
          cVelvetBlk + vec3(0.05, 0.018, 0.035),
          mix(vec3(0.26, 0.075, 0.025), vec3(0.11, 0.15, 0.35), 1.0 - smoothstep(0.0, 0.45, sAbs)),
          smokeDensity
        );

        vec3 interiorFlares = smokeUnderGlow + flareColor * rayIntensity * longFade;

        vec3 scatteredSmokeCol = mix(flareColor * 0.90, cChampagne, 0.32);
        vec3 coolVaporTint = mix(vec3(0.38, 0.56, 0.98), vec3(0.76, 0.68, 0.98), sAbs);
        scatteredSmokeCol = mix(scatteredSmokeCol, coolVaporTint, (1.0 - smoothstep(0.0, 0.46, sAbs)) * 0.38);

        float smokeScatterMask = smoothstep(0.24, 0.88, smokeDensity) * smoothstep(0.02, 0.25, dyPos);
        interiorFlares = mix(interiorFlares, scatteredSmokeCol * (0.56 + 0.52 * broadFlare), smokeScatterMask * 0.52);

        float shockBlend = 1.0 - smoothstep(0.24, 0.95, uShock);
        vec3 coneCol = mix(interiorFlares, shockBandCol, shockBlend * 0.90);

        if (dy >= -0.015 && dy < 0.24) {
          vec3 cIvoryPeach = vec3(0.9686, 0.9294, 0.9020);
          float sheathMask = smoothstep(-0.005, 0.010, dy) * (1.0 - smoothstep(0.055, 0.165, dy));
          float rimPreserve = smoothstep(0.002, 0.014, depthFromShock);
          coneCol = mix(coneCol, cIvoryPeach, sheathMask * rimPreserve * 0.90);

          float n1 = 0.19 * uCraftSpan;
          float n2 = 0.375 * uCraftSpan;
          float dNozzle = min(abs(x - n1), abs(x - n2));

          if (dy > 0.0 && dy < 0.16) {
            float diamondWave = cos(dy * 155.0 - uTime * 34.0) * 0.5 + 0.5;
            float diamondNodes = pow(diamondWave, 2.2);
            float jetWidth = mix(0.007, 0.019, dy / 0.16);
            float radialJet = exp(-pow(dNozzle / jetWidth, 2.0));
            float axialJet = exp(-dy * 22.0) * smoothstep(0.0, 0.006, dy);

            float flicker = 0.88 + 0.12 * sin(uTime * 61.0 + dNozzle * 120.0);
            float coreEnergy = radialJet * axialJet * (0.65 + 0.65 * diamondNodes) * flicker;

            vec3 diamondCoreCol = mix(vec3(0.98, 0.74, 0.34), vec3(1.0, 0.98, 0.95), radialJet);
            coneCol += diamondCoreCol * coreEnergy * 1.05;
          }
        }

        col = mix(skyCol, coneCol, uDissolve);
      }
    }

    if (dy >= -0.025 && dy < 0.22) {
      float wingCenter = 0.74 * uCraftSpan;
      float wingWidth = mix(0.24 * uCraftSpan, 0.42 * uCraftSpan, clamp((dy + 0.025) / 0.245, 0.0, 1.0));
      float wingLateral = exp(-pow((x - wingCenter) / max(wingWidth, 0.01), 2.0));
      float wingAxial = smoothstep(-0.025, 0.012, dy) * (1.0 - smoothstep(0.03, 0.21, dy));
      float wingTurb = 0.72 + 0.28 * fbm(vec2(signedX * 16.0, dy * 22.0 - uTime * 3.8));
      vec3 cLavPeriwinkle = mix(vec3(0.5490, 0.4863, 0.9098), vec3(0.7137, 0.6392, 0.9725), wingLateral);
      float wingPlumeAlpha = wingLateral * wingAxial * wingTurb * 0.56 * uDissolve;
      col = mix(col, cLavPeriwinkle, clamp(wingPlumeAlpha, 0.0, 0.65));
    }

    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
`;

// In-FBO Instanced Spark Streak Shader
const SPARK_VS_SOURCE = `#version 300 es
  in vec2 aQuad;      // x in [0,1] along streak, y in [-1,1] lateral
  in vec4 aSeg;       // x0, y0, x1, y1 in FBO pixel space (top-down)
  in float aHalfW;
  in vec4 aColor;

  uniform vec2 uResolution;

  out vec2 vLocal;
  out vec4 vColor;

  void main() {
    vec2 p0 = aSeg.xy;
    vec2 p1 = aSeg.zw;
    vec2 delta = p1 - p0;
    float len = max(length(delta), 0.001);
    vec2 dir = delta / len;
    vec2 perp = vec2(-dir.y, dir.x);

    vec2 pxPos = mix(p0, p1, aQuad.x) + perp * (aQuad.y * aHalfW);
    vec2 ndc = vec2(
      (pxPos.x / uResolution.x) * 2.0 - 1.0,
      1.0 - (pxPos.y / uResolution.y) * 2.0
    );

    gl_Position = vec4(ndc, 0.0, 1.0);
    vLocal = aQuad;
    vColor = aColor;
  }
`;

const SPARK_FS_SOURCE = `#version 300 es
  precision highp float;

  in vec2 vLocal;
  in vec4 vColor;

  out vec4 fragColor;

  void main() {
    float lateral = abs(vLocal.y);
    float axial = smoothstep(0.0, 0.14, vLocal.x) * smoothstep(1.0, 0.86, vLocal.x);
    float core = smoothstep(1.0, 0.12, lateral);
    float alpha = vColor.a * core * axial;
    fragColor = vec4(vColor.rgb, alpha);
  }
`;

// In-FBO Pre-Baked Delta-Wing Craft Sprite Shader
const SPRITE_VS_SOURCE = `#version 300 es
  in vec2 aUnitPos; // [0,1] x [0,1]

  uniform vec4 uRectPx;     // x0, y0 (top-left in top-down px), width, height
  uniform vec2 uResolution;

  out vec2 vUv;

  void main() {
    vec2 pxPos = uRectPx.xy + aUnitPos * uRectPx.zw;
    vec2 ndc = vec2(
      (pxPos.x / uResolution.x) * 2.0 - 1.0,
      1.0 - (pxPos.y / uResolution.y) * 2.0
    );
    gl_Position = vec4(ndc, 0.0, 1.0);
    vUv = aUnitPos;
  }
`;

const SPRITE_FS_SOURCE = `#version 300 es
  precision highp float;

  uniform sampler2D uSpriteTex;
  in vec2 vUv;
  out vec4 fragColor;

  void main() {
    fragColor = texture(uSpriteTex, vUv);
  }
`;

// Pass 2: 35mm Optical Post-Processing + Smooth Damped Sonic Boom Impulse
const PASS2_FS_SOURCE = `#version 300 es
  precision highp float;

  uniform sampler2D uSceneTex;
  uniform vec2 uResolution;
  uniform float uTime;
  uniform float uFilterMix;
  uniform float uBoomAge;
  uniform vec2 uBoomCenter;
  uniform float uBoomDistort;

  out vec4 fragColor;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  float luma(vec3 c) {
    return dot(c, vec3(0.2126, 0.7152, 0.0722));
  }

  void main() {
    vec2 screenUv = gl_FragCoord.xy / uResolution.xy;

    // Smoothly damped sonic-boom camera zoom & micro-shake (no abrupt snap)
    vec2 uv = screenUv;
    if (uBoomAge >= 0.0 && uBoomDistort > 0.001) {
      float decay = exp(-uBoomAge * 6.5);
      if (decay > 0.001) {
        float zoom = 1.0 + decay * 0.011 * uBoomDistort;
        vec2 shake = vec2(sin(uBoomAge * 92.0), cos(uBoomAge * 77.0)) * decay * 0.0038 * uBoomDistort;
        uv = clamp((uv - 0.5) / zoom + 0.5 + shake, 0.001, 0.999);
      }
    }

    float ringMask = 0.0;
    float boomFlash = 0.0;
    if (uBoomAge >= 0.0 && uBoomAge < 1.8) {
      float aspectR = uResolution.x / uResolution.y;
      vec2 d = (uv - uBoomCenter) * vec2(aspectR, 1.0);
      float r = length(d);
      float radius = uBoomAge * 1.55;
      float ringW = 0.028 + uBoomAge * 0.06;
      float k = (r - radius) / ringW;
      float ring = exp(-k * k);
      float fade = 1.0 - smoothstep(0.15, 1.8, uBoomAge);
      ringMask = ring * fade;
      vec2 dir = r > 1e-4 ? d / r : vec2(0.0);
      uv = clamp(uv - dir * vec2(1.0 / aspectR, 1.0) * ring * k * 0.022 * fade * uBoomDistort, 0.001, 0.999);
      boomFlash = exp(-uBoomAge * 7.5);
    }

    vec3 baseCol = texture(uSceneTex, uv).rgb;
    vec3 boomLight = vec3(0.98, 0.96, 0.93) * ringMask * 0.22 + vec3(1.0, 0.95, 0.90) * boomFlash * 0.30;

    if (uFilterMix <= 0.001) {
      fragColor = vec4(clamp(baseCol + boomLight, 0.0, 1.0), 1.0);
      return;
    }

    vec2 centered = uv * 2.0 - 1.0;
    float r2 = dot(centered, centered);
    vec2 texel = 1.0 / uResolution.xy;

    // 1. Anamorphic peripheral edge dispersion
    vec2 dispOffset = centered * r2 * 0.0028;
    float rChan = texture(uSceneTex, clamp(uv + dispOffset, 0.001, 0.999)).r;
    float gChan = baseCol.g;
    float bChan = texture(uSceneTex, clamp(uv - dispOffset * 0.85, 0.001, 0.999)).b;
    vec3 graded = vec3(rChan, gChan, bChan);

    // 2. Analog 35mm film halation (#FF4B1A) + pearlescent optical bloom
    vec3 halationSum = vec3(0.0);
    vec3 bloomSum = vec3(0.0);
    const float GOLDEN_ANGLE = 2.39996323;
    float radiusPx = max(uResolution.y * 0.016, 10.0);

    for (int i = 0; i < 12; i++) {
      float fi = float(i);
      float radNorm = sqrt((fi + 0.5) / 12.0);
      float ang = fi * GOLDEN_ANGLE;
      vec2 dir = vec2(cos(ang), sin(ang)) * radNorm * radiusPx * texel;
      vec3 tap = texture(uSceneTex, clamp(uv + dir, 0.001, 0.999)).rgb;

      float lum = luma(tap);
      float hiMask = smoothstep(0.62, 0.96, lum);
      float weight = exp(-radNorm * radNorm * 2.2) * hiMask;

      halationSum += tap * weight;
      bloomSum += tap * exp(-radNorm * radNorm * 1.4) * smoothstep(0.45, 0.92, lum);
    }
    halationSum /= 12.0;
    bloomSum /= 12.0;

    vec3 cHalationCrimson = vec3(1.0000, 0.2941, 0.1020);
    vec3 cPearlBloom      = vec3(1.0000, 0.9450, 0.9000);
    float lumCenter = luma(graded);
    float halationEdge = 1.0 - smoothstep(0.75, 0.98, lumCenter);
    graded += cHalationCrimson * luma(halationSum) * halationEdge * 0.58;
    graded += (bloomSum * cPearlBloom) * 0.24;

    // 3. Filmic S-curve & harmonic split-tone grade
    vec3 velvetBlack = vec3(0.0118, 0.0118, 0.0235);
    graded = max(graded, velvetBlack);

    vec3 sCurve = graded * graded * (3.0 - 2.0 * graded);
    graded = mix(graded, sCurve, 0.24);
    graded = graded / (1.0 + 0.14 * max(graded - 0.78, 0.0));

    float toneLum = luma(graded);
    vec3 shadowTint = vec3(0.94, 0.97, 1.06);
    vec3 highlightTint = vec3(1.045, 0.992, 0.955);
    graded *= mix(shadowTint, highlightTint, smoothstep(0.15, 0.85, toneLum));

    // 4. Optical vignette
    float vignette = 1.0 - 0.22 * smoothstep(0.32, 1.42, r2);
    graded *= vignette;

    // 5. Real-time silver-halide film grain
    float g1 = hash12(gl_FragCoord.xy + fract(uTime * 19.7) * 140.0) - 0.5;
    float g2 = hash12(gl_FragCoord.xy * 0.5 + fract(uTime * 13.1) * 95.0) - 0.5;
    float silverGrain = g1 * 0.65 + g2 * 0.35;
    float midWeight = 0.55 + 0.45 * sin(clamp(toneLum, 0.0, 1.0) * 3.14159);
    graded += silverGrain * 0.028 * midWeight;

    graded += boomLight;
    graded += vec3(1.0, 0.29, 0.10) * ringMask * 0.06;

    vec3 finalCol = mix(baseCol, clamp(graded, 0.0, 1.0), uFilterMix);
    fragColor = vec4(finalCol, 1.0);
  }
`;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

function computeCraftNormalizedY(progress: number): number {
  const p = Math.max(0, Math.min(1, progress));
  const climbFrac = 0.8;
  if (p <= climbFrac) {
    const u = p / climbFrac;
    const eased =
      u < 0.45
        ? 0.42 * Math.pow(u / 0.45, 1.24)
        : 0.42 + 0.58 * Math.pow((u - 0.45) / 0.55, 1.32);
    return lerp(1.16, -0.32, eased);
  }
  const tailU = (p - climbFrac) / (1.0 - climbFrac);
  return lerp(-0.32, -0.78, tailU);
}

function computeAltitude(progress: number): number {
  return smoothstep(0.05, 0.7, progress) * (1.0 - smoothstep(0.82, 1.0, progress));
}

function drawDeltaWingCraft(
  ctx: CanvasRenderingContext2D,
  craftX: number,
  craftY: number,
  craftLength: number,
  sceneHeight: number
) {
  const L = craftLength;
  const halfL = L * 0.5;
  const halfSpan = L * 0.48;

  ctx.save();
  ctx.translate(craftX, craftY);

  const tipX = halfSpan * 0.93;
  const tipY = halfL * 0.58;
  const trailLen = sceneHeight * 0.14;
  for (const side of [-1, 1]) {
    const grad = ctx.createLinearGradient(side * tipX, tipY, side * (tipX * 1.18), tipY + trailLen);
    grad.addColorStop(0, 'rgba(182, 163, 248, 0.42)');
    grad.addColorStop(0.5, 'rgba(140, 124, 232, 0.18)');
    grad.addColorStop(1, 'rgba(140, 124, 232, 0.0)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = Math.max(1.4, L * 0.014);
    ctx.beginPath();
    ctx.moveTo(side * tipX, tipY);
    ctx.quadraticCurveTo(
      side * (tipX * 1.08),
      tipY + trailLen * 0.45,
      side * (tipX * 1.18),
      tipY + trailLen
    );
    ctx.stroke();
  }

  const traceSilhouette = () => {
    ctx.beginPath();
    ctx.moveTo(0, -halfL);
    ctx.bezierCurveTo(
      halfSpan * 0.042, -halfL * 0.64,
      halfSpan * 0.062, -halfL * 0.32,
      halfSpan * 0.125, -halfL * 0.11
    );
    ctx.bezierCurveTo(
      halfSpan * 0.35, halfL * 0.13,
      halfSpan * 0.8, halfL * 0.35,
      halfSpan, halfL * 0.53
    );
    ctx.lineTo(halfSpan * 0.99, halfL * 0.595);
    ctx.lineTo(halfSpan * 0.85, halfL * 0.6);
    ctx.lineTo(halfSpan * 0.83, halfL * 0.585);
    ctx.lineTo(halfSpan * 0.65, halfL * 0.585);
    ctx.lineTo(halfSpan * 0.64, halfL * 0.6);
    ctx.lineTo(halfSpan * 0.46, halfL * 0.59);
    ctx.lineTo(halfSpan * 0.46, halfL * 0.71);
    ctx.lineTo(halfSpan * 0.29, halfL * 0.71);
    ctx.lineTo(halfSpan * 0.29, halfL * 0.68);
    ctx.lineTo(halfSpan * 0.27, halfL * 0.68);
    ctx.lineTo(halfSpan * 0.27, halfL * 0.73);
    ctx.lineTo(halfSpan * 0.11, halfL * 0.73);
    ctx.lineTo(halfSpan * 0.11, halfL * 0.67);
    ctx.lineTo(halfSpan * 0.042, halfL * 0.71);
    ctx.lineTo(0, halfL * 0.84);
    ctx.lineTo(-halfSpan * 0.042, halfL * 0.71);
    ctx.lineTo(-halfSpan * 0.11, halfL * 0.67);
    ctx.lineTo(-halfSpan * 0.11, halfL * 0.73);
    ctx.lineTo(-halfSpan * 0.27, halfL * 0.73);
    ctx.lineTo(-halfSpan * 0.27, halfL * 0.68);
    ctx.lineTo(-halfSpan * 0.29, halfL * 0.68);
    ctx.lineTo(-halfSpan * 0.29, halfL * 0.71);
    ctx.lineTo(-halfSpan * 0.46, halfL * 0.71);
    ctx.lineTo(-halfSpan * 0.46, halfL * 0.59);
    ctx.lineTo(-halfSpan * 0.64, halfL * 0.6);
    ctx.lineTo(-halfSpan * 0.65, halfL * 0.585);
    ctx.lineTo(-halfSpan * 0.83, halfL * 0.585);
    ctx.lineTo(-halfSpan * 0.85, halfL * 0.6);
    ctx.lineTo(-halfSpan * 0.99, halfL * 0.595);
    ctx.lineTo(-halfSpan, halfL * 0.53);
    ctx.bezierCurveTo(
      -halfSpan * 0.8, halfL * 0.35,
      -halfSpan * 0.35, halfL * 0.13,
      -halfSpan * 0.125, -halfL * 0.11
    );
    ctx.bezierCurveTo(
      -halfSpan * 0.062, -halfL * 0.32,
      -halfSpan * 0.042, -halfL * 0.64,
      0, -halfL
    );
    ctx.closePath();
  };

  traceSilhouette();
  ctx.shadowColor = 'rgba(247, 237, 230, 0.72)';
  ctx.shadowBlur = Math.max(4, L * 0.05);
  ctx.strokeStyle = 'rgba(252, 235, 212, 0.48)';
  ctx.lineWidth = Math.max(1.0, L * 0.011);
  ctx.stroke();

  ctx.shadowBlur = 0;
  traceSilhouette();
  ctx.fillStyle = '#020204';
  ctx.fill();

  ctx.restore();
}

export default function SupersonicLaunchLoader({ isVisible, onComplete }: SupersonicLaunchLoaderProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadBarRef = useRef<HTMLDivElement | null>(null);
  const loadFillRef = useRef<HTMLDivElement | null>(null);
  const loadPctRef = useRef<HTMLSpanElement | null>(null);
  const loadLabelRef = useRef<HTMLSpanElement | null>(null);
  const loadAnnounceRef = useRef<HTMLParagraphElement | null>(null);

  const [isExiting, setIsExiting] = useState(false);
  const [isCompleteVisual, setIsCompleteVisual] = useState(false);
  const [useFallback2D, setUseFallback2D] = useState(false);

  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const exitingRef = useRef(false);
  const completedRef = useRef(false);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const triggerExit = useCallback(() => {
    if (exitingRef.current || completedRef.current) return;
    exitingRef.current = true;
    setIsExiting(true);
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    exitTimerRef.current = setTimeout(() => {
      if (completedRef.current) return;
      completedRef.current = true;
      onCompleteRef.current();
    }, EXIT_DURATION_MS);
  }, []);

  useEffect(() => {
    if (!isVisible) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        triggerExit();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isVisible, triggerExit]);

  useEffect(() => {
    if (!isVisible) return;

    exitingRef.current = false;
    completedRef.current = false;
    setIsExiting(false);
    setIsCompleteVisual(false);

    const canvas = canvasRef.current;
    const stageEl = stageRef.current;
    if (!canvas || !stageEl) return;

    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let prefersReducedMotion = reducedMotionQuery.matches;
    const onReducedMotionChange = (e: MediaQueryListEvent) => {
      prefersReducedMotion = e.matches;
    };
    reducedMotionQuery.addEventListener?.('change', onReducedMotionChange);

    // Track font readiness so the loader settles smoothly once typography is ready
    let fontsReady = typeof document === 'undefined' || !document.fonts;
    if (!fontsReady) {
      document.fonts.ready.then(() => {
        fontsReady = true;
      }).catch(() => {
        fontsReady = true;
      });
    }

    // --- Loader Progress State ---
    let targetProgress = 0;
    let displayProgress = 0;
    let isLoadSimulated = true;
    let isLoadComplete = false;
    let lastPctShown = -1;
    let lastStageShown = '';

    const applyProgressUI = () => {
      if (loadFillRef.current) {
        loadFillRef.current.style.transform = `scaleX(${displayProgress.toFixed(4)})`;
      }
      const pct = Math.min(100, Math.floor(displayProgress * 100 + 0.0001));
      if (pct !== lastPctShown) {
        lastPctShown = pct;
        if (loadPctRef.current) {
          loadPctRef.current.textContent = pct >= 100 ? '100%' : `${String(pct).padStart(2, '0')}%`;
        }
        loadBarRef.current?.setAttribute('aria-valuenow', String(pct));
      }
      let stage: string = LOAD_STAGES[0].label;
      for (const s of LOAD_STAGES) {
        if (displayProgress >= s.at - 0.002) stage = s.label;
      }
      if (stage !== lastStageShown) {
        lastStageShown = stage;
        if (loadLabelRef.current) loadLabelRef.current.textContent = stage;
        if (loadAnnounceRef.current) {
          loadAnnounceRef.current.textContent =
            stage === 'SYSTEMS NOMINAL' ? 'Loading complete' : stage.toLowerCase();
        }
      }
      if (displayProgress >= 0.999 && !isLoadComplete) {
        isLoadComplete = true;
        displayProgress = 1;
        if (loadFillRef.current) loadFillRef.current.style.transform = 'scaleX(1)';
        if (loadPctRef.current) loadPctRef.current.textContent = '100%';
        if (loadLabelRef.current) loadLabelRef.current.textContent = 'SYSTEMS NOMINAL';
        loadBarRef.current?.setAttribute('aria-valuenow', '100');
        setIsCompleteVisual(true);
        window.dispatchEvent(new CustomEvent('aether:ready'));
        if (!exitingRef.current) {
          holdTimerRef.current = setTimeout(triggerExit, prefersReducedMotion ? 160 : COMPLETE_HOLD_MS);
        }
      }
    };

    window.AetherLoader = {
      setProgress(p: number) {
        isLoadSimulated = false;
        targetProgress = Math.max(targetProgress, Math.min(1, Number(p) || 0));
      },
      complete() {
        isLoadSimulated = false;
        targetProgress = 1;
      },
      reset() {
        isLoadSimulated = true;
        targetProgress = 0;
        displayProgress = 0;
        isLoadComplete = false;
        lastPctShown = -1;
        lastStageShown = '';
        setIsCompleteVisual(false);
        applyProgressUI();
      },
    };

    // --- Pre-allocated Spark Particle Pool (Zero GC Allocation) ---
    interface Spark {
      active: boolean;
      x: number;
      y: number;
      vx: number;
      vy: number;
      life: number;
      maxLife: number;
      halfW: number;
      r: number;
      g: number;
      b: number;
    }

    const sparks: Spark[] = Array.from({ length: MAX_SPARKS }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 1,
      halfW: 1,
      r: 1,
      g: 1,
      b: 1,
    }));
    let sparkCursor = 0;
    let sparkSpawnAccumulator = 0;
    const sparkInstanceData = new Float32Array(MAX_SPARKS * SPARK_FLOATS);

    const spawnSpark = (craftX: number, tailY: number, halfSpan: number, height: number) => {
      let slot: Spark | null = null;
      for (let attempt = 0; attempt < MAX_SPARKS; attempt++) {
        const idx = (sparkCursor + attempt) % MAX_SPARKS;
        if (!sparks[idx].active) {
          slot = sparks[idx];
          sparkCursor = (idx + 1) % MAX_SPARKS;
          break;
        }
      }
      if (!slot) return;

      const nOff = NOZZLE_OFFSETS[Math.floor(Math.random() * NOZZLE_OFFSETS.length)];
      const spreadX = (Math.random() - 0.5) * halfSpan * 0.14;
      const color = SPARK_PALETTE_RGB[Math.floor(Math.random() * SPARK_PALETTE_RGB.length)];

      slot.active = true;
      slot.x = craftX + nOff * halfSpan + spreadX;
      slot.y = tailY + Math.random() * height * 0.015;
      slot.vx = (nOff * 1.45 + (Math.random() - 0.5) * 0.95) * height * 0.22;
      slot.vy = height * (0.68 + Math.random() * 0.62);
      slot.life = 0;
      slot.maxLife = 0.45 + Math.random() * 0.55;
      slot.halfW = 0.65 + Math.random() * 1.05;
      slot.r = color[0];
      slot.g = color[1];
      slot.b = color[2];
    };

    const stepSparks = (
      dt: number,
      craftX: number,
      tailY: number,
      halfSpan: number,
      width: number,
      height: number,
      craftVisible: boolean
    ): number => {
      if (craftVisible) {
        sparkSpawnAccumulator += dt * 240;
        while (sparkSpawnAccumulator >= 1) {
          spawnSpark(craftX, tailY, halfSpan, height);
          sparkSpawnAccumulator -= 1;
        }
      }

      let activeCount = 0;
      for (let i = 0; i < MAX_SPARKS; i++) {
        const p = sparks[i];
        if (!p.active) continue;

        p.life += dt;
        if (p.life >= p.maxLife || p.y > height * 1.05) {
          p.active = false;
          continue;
        }

        const turbX = Math.sin(p.y * 0.035 + p.life * 14.0) * width * 0.04;
        p.x += (p.vx + turbX) * dt;
        p.y += p.vy * dt;

        const alpha = (1.0 - p.life / p.maxLife) * 0.72;
        const streakLen = p.vy * 0.026;
        const base = activeCount * SPARK_FLOATS;

        sparkInstanceData[base] = p.x;
        sparkInstanceData[base + 1] = p.y - streakLen;
        sparkInstanceData[base + 2] = p.x + p.vx * 0.012;
        sparkInstanceData[base + 3] = p.y;
        sparkInstanceData[base + 4] = p.halfW;
        sparkInstanceData[base + 5] = p.r;
        sparkInstanceData[base + 6] = p.g;
        sparkInstanceData[base + 7] = p.b;
        sparkInstanceData[base + 8] = alpha;
        activeCount++;
      }
      return activeCount;
    };

    // --- WebGL2 Resources (Zero Readbacks) ---
    let gl: WebGL2RenderingContext | null = null;
    let pass1Program: WebGLProgram | null = null;
    let pass2Program: WebGLProgram | null = null;
    let sparkProgram: WebGLProgram | null = null;
    let spriteProgram: WebGLProgram | null = null;

    let quadVbo: WebGLBuffer | null = null;
    let sparkQuadVbo: WebGLBuffer | null = null;
    let sparkInstVbo: WebGLBuffer | null = null;
    let spriteUnitVbo: WebGLBuffer | null = null;

    let pass1Vao: WebGLVertexArrayObject | null = null;
    let pass2Vao: WebGLVertexArrayObject | null = null;
    let sparkVao: WebGLVertexArrayObject | null = null;
    let spriteVao: WebGLVertexArrayObject | null = null;

    let sceneFbo: WebGLFramebuffer | null = null;
    let sceneColorTex: WebGLTexture | null = null;
    let craftTex: WebGLTexture | null = null;

    let craftSpriteMetrics = {
      width: 0,
      height: 0,
      halfW: 0,
      topPad: 0,
      craftLen: 0,
      fboH: 0,
    };

    const compileShader = (glCtx: WebGL2RenderingContext, type: number, src: string) => {
      const s = glCtx.createShader(type);
      if (!s) return null;
      glCtx.shaderSource(s, src);
      glCtx.compileShader(s);
      if (!glCtx.getShaderParameter(s, glCtx.COMPILE_STATUS)) {
        glCtx.deleteShader(s);
        return null;
      }
      return s;
    };

    const linkProgram = (glCtx: WebGL2RenderingContext, vsSrc: string, fsSrc: string) => {
      const vs = compileShader(glCtx, glCtx.VERTEX_SHADER, vsSrc);
      const fs = compileShader(glCtx, glCtx.FRAGMENT_SHADER, fsSrc);
      if (!vs || !fs) {
        if (vs) glCtx.deleteShader(vs);
        if (fs) glCtx.deleteShader(fs);
        return null;
      }
      const prog = glCtx.createProgram();
      if (!prog) {
        glCtx.deleteShader(vs);
        glCtx.deleteShader(fs);
        return null;
      }
      glCtx.attachShader(prog, vs);
      glCtx.attachShader(prog, fs);
      glCtx.linkProgram(prog);
      glCtx.deleteShader(vs);
      glCtx.deleteShader(fs);
      if (!glCtx.getProgramParameter(prog, glCtx.LINK_STATUS)) {
        glCtx.deleteProgram(prog);
        return null;
      }
      return prog;
    };

    let pass1Uniforms: {
      uResolution: WebGLUniformLocation | null;
      uTailY: WebGLUniformLocation | null;
      uTime: WebGLUniformLocation | null;
      uDissolve: WebGLUniformLocation | null;
      uCraftSpan: WebGLUniformLocation | null;
      uAltitude: WebGLUniformLocation | null;
    } | null = null;

    let pass2Uniforms: {
      uSceneTex: WebGLUniformLocation | null;
      uResolution: WebGLUniformLocation | null;
      uTime: WebGLUniformLocation | null;
      uFilterMix: WebGLUniformLocation | null;
      uBoomAge: WebGLUniformLocation | null;
      uBoomCenter: WebGLUniformLocation | null;
      uBoomDistort: WebGLUniformLocation | null;
    } | null = null;

    let sparkUniforms: { uResolution: WebGLUniformLocation | null } | null = null;
    let spriteUniforms: {
      uRectPx: WebGLUniformLocation | null;
      uResolution: WebGLUniformLocation | null;
      uSpriteTex: WebGLUniformLocation | null;
    } | null = null;

    let fboWidth = 0;
    let fboHeight = 0;
    let screenWidth = 0;
    let screenHeight = 0;
    let pass1ScaleFactor = 1.0;

    const bakeCraftSprite = (glCtx: WebGL2RenderingContext, craftLen: number, fboH: number) => {
      const halfL = craftLen * 0.5;
      const halfSpan = craftLen * 0.48;
      const pad = Math.max(16, craftLen * 0.14);
      const halfW = Math.ceil(halfSpan * 1.14 + pad);
      const topPad = Math.ceil(halfL + pad);
      const bottomPad = Math.ceil(Math.max(halfL * 0.84, halfL * 0.58 + fboH * 0.14) + pad);
      const texW = Math.max(4, halfW * 2);
      const texH = Math.max(4, topPad + bottomPad);

      const spriteCanvas = document.createElement('canvas');
      spriteCanvas.width = texW;
      spriteCanvas.height = texH;
      const sCtx = spriteCanvas.getContext('2d');
      if (!sCtx) return;

      drawDeltaWingCraft(sCtx, halfW, topPad, craftLen, fboH);

      if (!craftTex) craftTex = glCtx.createTexture();
      glCtx.bindTexture(glCtx.TEXTURE_2D, craftTex);
      glCtx.texParameteri(glCtx.TEXTURE_2D, glCtx.TEXTURE_WRAP_S, glCtx.CLAMP_TO_EDGE);
      glCtx.texParameteri(glCtx.TEXTURE_2D, glCtx.TEXTURE_WRAP_T, glCtx.CLAMP_TO_EDGE);
      glCtx.texParameteri(glCtx.TEXTURE_2D, glCtx.TEXTURE_MIN_FILTER, glCtx.LINEAR);
      glCtx.texParameteri(glCtx.TEXTURE_2D, glCtx.TEXTURE_MAG_FILTER, glCtx.LINEAR);
      glCtx.pixelStorei(glCtx.UNPACK_FLIP_Y_WEBGL, false);
      glCtx.pixelStorei(glCtx.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      glCtx.texImage2D(glCtx.TEXTURE_2D, 0, glCtx.RGBA, glCtx.RGBA, glCtx.UNSIGNED_BYTE, spriteCanvas);
      glCtx.pixelStorei(glCtx.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);

      craftSpriteMetrics = {
        width: texW,
        height: texH,
        halfW,
        topPad,
        craftLen,
        fboH,
      };
    };

    const ensureRenderTargets = (cssW: number, cssH: number) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const nextScreenW = Math.max(1, Math.floor(cssW * dpr));
      const nextScreenH = Math.max(1, Math.floor(cssH * dpr));

      const fboDpr = Math.min(dpr, 1.25) * pass1ScaleFactor;
      const nextFboW = Math.max(1, Math.floor(cssW * fboDpr));
      const nextFboH = Math.max(1, Math.floor(cssH * fboDpr));

      if (nextScreenW !== screenWidth || nextScreenH !== screenHeight) {
        screenWidth = nextScreenW;
        screenHeight = nextScreenH;
        canvas.width = screenWidth;
        canvas.height = screenHeight;
      }

      if (gl && (nextFboW !== fboWidth || nextFboH !== fboHeight)) {
        fboWidth = nextFboW;
        fboHeight = nextFboH;

        gl.bindTexture(gl.TEXTURE_2D, sceneColorTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, fboWidth, fboHeight, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);

        gl.bindFramebuffer(gl.FRAMEBUFFER, sceneFbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sceneColorTex, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);

        const craftLen = Math.min(0.175 * fboHeight, (fboWidth * 0.42) / 0.48);
        bakeCraftSprite(gl, craftLen, fboHeight);
      }
    };

    const initWebGL2 = (): boolean => {
      try {
        if (useFallback2D) return false;
        gl = canvas.getContext('webgl2', {
          alpha: false,
          antialias: false,
          depth: false,
          stencil: false,
          powerPreference: 'high-performance',
        });
        if (!gl) return false;

        pass1Program = linkProgram(gl, PASS1_VS_SOURCE, PASS1_FS_SOURCE);
        pass2Program = linkProgram(gl, PASS1_VS_SOURCE, PASS2_FS_SOURCE);
        sparkProgram = linkProgram(gl, SPARK_VS_SOURCE, SPARK_FS_SOURCE);
        spriteProgram = linkProgram(gl, SPRITE_VS_SOURCE, SPRITE_FS_SOURCE);
        if (!pass1Program || !pass2Program || !sparkProgram || !spriteProgram) return false;

        quadVbo = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, quadVbo);
        gl.bufferData(
          gl.ARRAY_BUFFER,
          new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
          gl.STATIC_DRAW
        );

        pass1Vao = gl.createVertexArray();
        gl.bindVertexArray(pass1Vao);
        const p1Pos = gl.getAttribLocation(pass1Program, 'aPos');
        gl.enableVertexAttribArray(p1Pos);
        gl.vertexAttribPointer(p1Pos, 2, gl.FLOAT, false, 0, 0);

        pass2Vao = gl.createVertexArray();
        gl.bindVertexArray(pass2Vao);
        const p2Pos = gl.getAttribLocation(pass2Program, 'aPos');
        gl.enableVertexAttribArray(p2Pos);
        gl.vertexAttribPointer(p2Pos, 2, gl.FLOAT, false, 0, 0);

        // Instanced spark VAO
        sparkQuadVbo = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, sparkQuadVbo);
        gl.bufferData(
          gl.ARRAY_BUFFER,
          new Float32Array([0, -1, 0, 1, 1, -1, 1, -1, 0, 1, 1, 1]),
          gl.STATIC_DRAW
        );
        sparkInstVbo = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, sparkInstVbo);
        gl.bufferData(gl.ARRAY_BUFFER, MAX_SPARKS * SPARK_FLOATS * 4, gl.DYNAMIC_DRAW);

        sparkVao = gl.createVertexArray();
        gl.bindVertexArray(sparkVao);
        const sQuadLoc = gl.getAttribLocation(sparkProgram, 'aQuad');
        gl.bindBuffer(gl.ARRAY_BUFFER, sparkQuadVbo);
        gl.enableVertexAttribArray(sQuadLoc);
        gl.vertexAttribPointer(sQuadLoc, 2, gl.FLOAT, false, 0, 0);

        const stride = SPARK_FLOATS * 4;
        gl.bindBuffer(gl.ARRAY_BUFFER, sparkInstVbo);
        const sSegLoc = gl.getAttribLocation(sparkProgram, 'aSeg');
        gl.enableVertexAttribArray(sSegLoc);
        gl.vertexAttribPointer(sSegLoc, 4, gl.FLOAT, false, stride, 0);
        gl.vertexAttribDivisor(sSegLoc, 1);

        const sHalfWLoc = gl.getAttribLocation(sparkProgram, 'aHalfW');
        gl.enableVertexAttribArray(sHalfWLoc);
        gl.vertexAttribPointer(sHalfWLoc, 1, gl.FLOAT, false, stride, 16);
        gl.vertexAttribDivisor(sHalfWLoc, 1);

        const sColLoc = gl.getAttribLocation(sparkProgram, 'aColor');
        gl.enableVertexAttribArray(sColLoc);
        gl.vertexAttribPointer(sColLoc, 4, gl.FLOAT, false, stride, 20);
        gl.vertexAttribDivisor(sColLoc, 1);

        // Craft sprite quad VAO
        spriteUnitVbo = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, spriteUnitVbo);
        gl.bufferData(
          gl.ARRAY_BUFFER,
          new Float32Array([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1]),
          gl.STATIC_DRAW
        );
        spriteVao = gl.createVertexArray();
        gl.bindVertexArray(spriteVao);
        const spUnitLoc = gl.getAttribLocation(spriteProgram, 'aUnitPos');
        gl.enableVertexAttribArray(spUnitLoc);
        gl.vertexAttribPointer(spUnitLoc, 2, gl.FLOAT, false, 0, 0);

        gl.bindVertexArray(null);

        // Uniforms
        pass1Uniforms = {
          uResolution: gl.getUniformLocation(pass1Program, 'uResolution'),
          uTailY: gl.getUniformLocation(pass1Program, 'uTailY'),
          uTime: gl.getUniformLocation(pass1Program, 'uTime'),
          uDissolve: gl.getUniformLocation(pass1Program, 'uDissolve'),
          uCraftSpan: gl.getUniformLocation(pass1Program, 'uCraftSpan'),
          uAltitude: gl.getUniformLocation(pass1Program, 'uAltitude'),
        };

        pass2Uniforms = {
          uSceneTex: gl.getUniformLocation(pass2Program, 'uSceneTex'),
          uResolution: gl.getUniformLocation(pass2Program, 'uResolution'),
          uTime: gl.getUniformLocation(pass2Program, 'uTime'),
          uFilterMix: gl.getUniformLocation(pass2Program, 'uFilterMix'),
          uBoomAge: gl.getUniformLocation(pass2Program, 'uBoomAge'),
          uBoomCenter: gl.getUniformLocation(pass2Program, 'uBoomCenter'),
          uBoomDistort: gl.getUniformLocation(pass2Program, 'uBoomDistort'),
        };

        sparkUniforms = {
          uResolution: gl.getUniformLocation(sparkProgram, 'uResolution'),
        };

        spriteUniforms = {
          uRectPx: gl.getUniformLocation(spriteProgram, 'uRectPx'),
          uResolution: gl.getUniformLocation(spriteProgram, 'uResolution'),
          uSpriteTex: gl.getUniformLocation(spriteProgram, 'uSpriteTex'),
        };

        sceneColorTex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, sceneColorTex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

        sceneFbo = gl.createFramebuffer();
        return true;
      } catch {
        return false;
      }
    };

    const webglReady = initWebGL2();
    if (!webglReady && !useFallback2D) {
      setUseFallback2D(true);
    }

    // Canvas2D Fallback Buffer (only if WebGL2 unavailable)
    const FB_W = 640;
    const FB_H = 360;
    const fbCanvas = !webglReady ? document.createElement('canvas') : null;
    let fbCtx: CanvasRenderingContext2D | null = null;
    let fbImg: ImageData | null = null;
    let fbPix: Uint32Array | null = null;
    let fallback2DCtx: CanvasRenderingContext2D | null = null;

    if (!webglReady && fbCanvas) {
      fbCanvas.width = FB_W;
      fbCanvas.height = FB_H;
      fbCtx = fbCanvas.getContext('2d', { alpha: false });
      if (fbCtx) {
        fbImg = fbCtx.createImageData(FB_W, FB_H);
        fbPix = new Uint32Array(fbImg.data.buffer);
      }
      fallback2DCtx = canvas.getContext('2d', { alpha: false });
    }

    const renderFallbackShader = (tailY: number) => {
      if (!fbCtx || !fbImg || !fbPix) return;
      const aspect = FB_W / FB_H;
      for (let py = 0; py < FB_H; py++) {
        const ny = (py + 0.5) / FB_H;
        const dy = ny - tailY;
        const dyPos = Math.max(dy, 0);
        const skyT = Math.pow(ny, 0.88);
        const skyR = lerp(5, 16, skyT);
        const skyG = lerp(62, 92, skyT);
        const skyB = lerp(184, 235, skyT);

        const wOut = 0.032 + 1.48 * Math.pow(dyPos, 1.42);
        const slope = 1.48 * 1.42 * Math.pow(Math.max(dyPos, 1e-4), 0.42);
        const perpScale = 1.0 / Math.sqrt(1.0 + slope * slope);
        const rowOff = py * FB_W;

        for (let px = 0; px < FB_W; px++) {
          const nx = (px + 0.5) / FB_W;
          const signedX = (nx - 0.5) * aspect;
          const x = Math.abs(signedX);
          let r = skyR;
          let g = skyG;
          let b = skyB;

          if (dy >= -0.01) {
            const dOut = (x - wOut) * perpScale;
            const haloW = lerp(0.016, 0.056, Math.pow(Math.min(dyPos, 1.35), 0.88));
            const shockW = lerp(0.024, 0.095, Math.pow(Math.min(dyPos, 1.35), 0.9));

            if (dOut > 0 && dOut < haloW) {
              const h = smoothstep(0, 1, 1.0 - dOut / haloW);
              r = lerp(skyR, 255, h * h);
              g = lerp(skyG, 253, h * h);
              b = lerp(skyB, 248, h);
            } else if (dOut <= 0) {
              const sSigned = signedX / Math.max(wOut, 0.028);
              const sAbs = Math.abs(sSigned);
              const ray = 0.55 + 0.45 * Math.sin(sSigned * 28.0);
              if (sAbs < 0.18) {
                r = 45 + 180 * ray;
                g = 115 + 120 * ray;
                b = 255;
              } else if (sAbs < 0.42) {
                r = 145 + 100 * ray;
                g = 95 + 135 * ray;
                b = 255;
              } else {
                r = 255 * ray;
                g = lerp(224, 93, (sAbs - 0.42) / 0.58) * ray;
                b = lerp(158, 4, (sAbs - 0.42) / 0.58) * ray;
              }

              const uS = Math.min(1, -dOut / shockW);
              if (uS < 0.65) {
                const sb = 1.0 - smoothstep(0.15, 0.65, uS);
                r = lerp(r, 255, sb);
                g = lerp(g, lerp(253, 106, uS / 0.65), sb);
                b = lerp(b, lerp(248, 0, uS / 0.65), sb);
              }
            }
          }
          fbPix[rowOff + px] = (255 << 24) | ((b | 0) << 16) | ((g | 0) << 8) | (r | 0);
        }
      }
      fbCtx.putImageData(fbImg, 0, 0);
    };

    // Observe container dimensions
    let cssW = stageEl.clientWidth || window.innerWidth;
    let cssH = stageEl.clientHeight || window.innerHeight;
    ensureRenderTargets(cssW, cssH);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0 && entry.contentRect.height > 0) {
          cssW = entry.contentRect.width;
          cssH = entry.contentRect.height;
          ensureRenderTargets(cssW, cssH);
        }
      }
    });
    resizeObserver.observe(stageEl);

    // Animation Clock & Adaptive Frame Monitor
    let rafId = 0;
    let cycleStartTime: number | null = null;
    let lastFrameTime: number | null = null;
    let pausedAt: number | null = null;
    let boomTime: number | null = null;
    let boomCenter: [number, number] = [0.5, 0.5];
    let boomFiredThisCycle = false;
    let slowFrameAvgMs = 16.6;
    let hasDownscaledFbo = false;

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (pausedAt === null) pausedAt = performance.now();
      } else if (pausedAt !== null) {
        const shift = performance.now() - pausedAt;
        if (cycleStartTime !== null) cycleStartTime += shift;
        if (boomTime !== null) boomTime += shift;
        pausedAt = null;
        lastFrameTime = null;
        rafId = requestAnimationFrame(renderFrame);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const renderFrame = (timestamp: number) => {
      if (document.hidden || completedRef.current) return;

      if (cycleStartTime === null) cycleStartTime = timestamp;
      if (lastFrameTime === null) lastFrameTime = timestamp;

      const rawDtMs = timestamp - lastFrameTime;
      const dt = Math.min(0.05, Math.max(0.001, rawDtMs * 0.001));
      lastFrameTime = timestamp;

      // Adaptive Pass 1 FBO scaling if device struggles (>22ms rolling avg)
      if (webglReady && !hasDownscaledFbo && rawDtMs > 0 && rawDtMs < 100) {
        slowFrameAvgMs = slowFrameAvgMs * 0.9 + rawDtMs * 0.1;
        if (slowFrameAvgMs > 23 && pass1ScaleFactor > 0.78) {
          pass1ScaleFactor = 0.78;
          hasDownscaledFbo = true;
          ensureRenderTargets(cssW, cssH);
        }
      }

      const elapsed = timestamp - cycleStartTime;
      let progress = elapsed / CYCLE_DURATION_MS;
      if (progress >= 1.0) {
        cycleStartTime = timestamp;
        progress = 0.0;
        boomFiredThisCycle = false;
      }

      const timeSec = (timestamp % 3600000) * 0.001;

      // Smooth monotonic progress ramp + exponential damping
      if (isLoadSimulated && !isLoadComplete) {
        const loadSpeed = prefersReducedMotion ? 0.85 : 1.0 / NOMINAL_LOAD_SECONDS;
        const maxUnready = fontsReady ? 1.0 : 0.94;
        targetProgress = Math.min(maxUnready, targetProgress + dt * loadSpeed);
      }
      if (!isLoadComplete) {
        const smoothRate = 1.0 - Math.exp(-10.0 * dt);
        displayProgress = Math.min(1.0, displayProgress + (targetProgress - displayProgress) * smoothRate);
        if (targetProgress >= 1.0 && displayProgress > 0.996) {
          displayProgress = 1.0;
        }
        applyProgressUI();
      }

      const normCraftY = computeCraftNormalizedY(progress);
      const wakeDissolve =
        progress <= 0.8 ? 1.0 : 1.0 - smoothstep(0.8, 1.0, progress) * 0.92;

      const buffetIntensity = Math.sin(Math.min(progress / 0.8, 1.0) * Math.PI);

      if (webglReady && gl && pass1Program && pass2Program && sparkProgram && spriteProgram) {
        const w = fboWidth;
        const h = fboHeight;
        const craftLen = craftSpriteMetrics.craftLen || Math.min(0.175 * h, (w * 0.42) / 0.48);
        const halfSpan = craftLen * 0.48;

        const jitterX = Math.sin(timeSec * 49.0) * w * 0.0007 * buffetIntensity;
        const jitterY = Math.cos(timeSec * 57.0) * h * 0.0005 * buffetIntensity;
        const craftX = w * 0.5 + jitterX;
        const craftY = normCraftY * h + jitterY;
        const tailYNorm = (craftY + craftLen * 0.355) / h;
        const tailYPx = tailYNorm * h;

        const machNum = 0.55 + Math.pow(Math.min(progress / 0.8, 1.0), 1.3) * 3.25;
        if (!boomFiredThisCycle && machNum >= 1.0 && progress < 0.8) {
          boomFiredThisCycle = true;
          boomTime = timestamp;
          boomCenter = [craftX / w, 1.0 - craftY / h];
        }
        const boomAge = boomTime !== null ? (timestamp - boomTime) * 0.001 : -1.0;

        // PASS 1 + SPARKS + CRAFT -> sceneFbo
        gl.bindFramebuffer(gl.FRAMEBUFFER, sceneFbo);
        gl.viewport(0, 0, w, h);
        gl.disable(gl.BLEND);

        gl.useProgram(pass1Program);
        gl.bindVertexArray(pass1Vao);
        gl.uniform2f(pass1Uniforms!.uResolution, w, h);
        gl.uniform1f(pass1Uniforms!.uTailY, tailYNorm);
        gl.uniform1f(pass1Uniforms!.uTime, timeSec);
        gl.uniform1f(pass1Uniforms!.uDissolve, wakeDissolve);
        gl.uniform1f(pass1Uniforms!.uCraftSpan, halfSpan / h);
        gl.uniform1f(pass1Uniforms!.uAltitude, computeAltitude(progress));
        gl.drawArrays(gl.TRIANGLES, 0, 6);

        const craftVisible = normCraftY > -0.26 && normCraftY < 1.26;
        const activeSparks = stepSparks(dt, craftX, tailYPx, halfSpan, w, h, craftVisible);
        if (activeSparks > 0) {
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
          gl.useProgram(sparkProgram);
          gl.bindVertexArray(sparkVao);
          gl.uniform2f(sparkUniforms!.uResolution, w, h);
          gl.bindBuffer(gl.ARRAY_BUFFER, sparkInstVbo);
          gl.bufferSubData(
            gl.ARRAY_BUFFER,
            0,
            sparkInstanceData.subarray(0, activeSparks * SPARK_FLOATS)
          );
          gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, activeSparks);
        }

        if (craftVisible && craftTex) {
          gl.enable(gl.BLEND);
          gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
          gl.useProgram(spriteProgram);
          gl.bindVertexArray(spriteVao);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, craftTex);
          gl.uniform1i(spriteUniforms!.uSpriteTex, 0);
          gl.uniform2f(spriteUniforms!.uResolution, w, h);
          gl.uniform4f(
            spriteUniforms!.uRectPx,
            craftX - craftSpriteMetrics.halfW,
            craftY - craftSpriteMetrics.topPad,
            craftSpriteMetrics.width,
            craftSpriteMetrics.height
          );
          gl.drawArrays(gl.TRIANGLES, 0, 6);
        }

        // PASS 2: 35mm Optical Grade + Sonic Boom -> Default Screen Framebuffer
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.disable(gl.BLEND);
        gl.viewport(0, 0, screenWidth, screenHeight);
        gl.useProgram(pass2Program);
        gl.bindVertexArray(pass2Vao);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, sceneColorTex);
        gl.uniform1i(pass2Uniforms!.uSceneTex, 0);
        gl.uniform2f(pass2Uniforms!.uResolution, screenWidth, screenHeight);
        gl.uniform1f(pass2Uniforms!.uTime, timeSec);
        gl.uniform1f(pass2Uniforms!.uFilterMix, 1.0);
        gl.uniform1f(pass2Uniforms!.uBoomAge, boomAge);
        gl.uniform2f(pass2Uniforms!.uBoomCenter, boomCenter[0], boomCenter[1]);
        gl.uniform1f(pass2Uniforms!.uBoomDistort, prefersReducedMotion ? 0.0 : 1.0);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      } else if (fallback2DCtx && fbCanvas) {
        const w = screenWidth;
        const h = screenHeight;
        const craftLen = Math.min(0.175 * h, (w * 0.42) / 0.48);
        const halfSpan = craftLen * 0.48;
        const craftX = w * 0.5 + Math.sin(timeSec * 49.0) * w * 0.0007 * buffetIntensity;
        const craftY = normCraftY * h + Math.cos(timeSec * 57.0) * h * 0.0005 * buffetIntensity;
        const tailYNorm = (craftY + craftLen * 0.355) / h;

        renderFallbackShader(tailYNorm);
        fallback2DCtx.imageSmoothingEnabled = true;
        fallback2DCtx.drawImage(fbCanvas, 0, 0, w, h);

        const craftVisible = normCraftY > -0.26 && normCraftY < 1.26;
        const activeSparks = stepSparks(dt, craftX, tailYNorm * h, halfSpan, w, h, craftVisible);
        if (activeSparks > 0) {
          fallback2DCtx.save();
          fallback2DCtx.globalCompositeOperation = 'lighter';
          fallback2DCtx.lineCap = 'round';
          for (let i = 0; i < activeSparks; i++) {
            const b = i * SPARK_FLOATS;
            const r = Math.round(sparkInstanceData[b + 5] * 255);
            const g = Math.round(sparkInstanceData[b + 6] * 255);
            const bl = Math.round(sparkInstanceData[b + 7] * 255);
            fallback2DCtx.strokeStyle = `rgb(${r},${g},${bl})`;
            fallback2DCtx.globalAlpha = sparkInstanceData[b + 8];
            fallback2DCtx.lineWidth = sparkInstanceData[b + 4] * 1.6;
            fallback2DCtx.beginPath();
            fallback2DCtx.moveTo(sparkInstanceData[b], sparkInstanceData[b + 1]);
            fallback2DCtx.lineTo(sparkInstanceData[b + 2], sparkInstanceData[b + 3]);
            fallback2DCtx.stroke();
          }
          fallback2DCtx.restore();
        }
        if (craftVisible) {
          drawDeltaWingCraft(fallback2DCtx, craftX, craftY, craftLen, h);
        }
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    applyProgressUI();
    rafId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      reducedMotionQuery.removeEventListener?.('change', onReducedMotionChange);
      if (holdTimerRef.current) {
        clearTimeout(holdTimerRef.current);
        holdTimerRef.current = null;
      }
      if (exitTimerRef.current) {
        clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
      delete window.AetherLoader;

      if (gl) {
        if (pass1Vao) gl.deleteVertexArray(pass1Vao);
        if (pass2Vao) gl.deleteVertexArray(pass2Vao);
        if (sparkVao) gl.deleteVertexArray(sparkVao);
        if (spriteVao) gl.deleteVertexArray(spriteVao);
        if (quadVbo) gl.deleteBuffer(quadVbo);
        if (sparkQuadVbo) gl.deleteBuffer(sparkQuadVbo);
        if (sparkInstVbo) gl.deleteBuffer(sparkInstVbo);
        if (spriteUnitVbo) gl.deleteBuffer(spriteUnitVbo);
        if (sceneColorTex) gl.deleteTexture(sceneColorTex);
        if (craftTex) gl.deleteTexture(craftTex);
        if (sceneFbo) gl.deleteFramebuffer(sceneFbo);
        if (pass1Program) gl.deleteProgram(pass1Program);
        if (pass2Program) gl.deleteProgram(pass2Program);
        if (sparkProgram) gl.deleteProgram(sparkProgram);
        if (spriteProgram) gl.deleteProgram(spriteProgram);
      }
    };
  }, [isVisible, triggerExit, useFallback2D]);

  if (!isVisible) return null;

  return (
    <div
      ref={stageRef}
      id="supersonic-launch-loader"
      className={`launch-loader-overlay ${isExiting ? 'exiting' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="Project Pyros Supersonic Launch Loader"
    >
      <canvas
        key={useFallback2D ? 'fallback-2d' : 'webgl2'}
        ref={canvasRef}
        id="launch-canvas"
        className="launch-loader-canvas"
        aria-hidden="true"
      />

      <div className="launch-loader-hud">
        <div className="launch-loader-brand">
          <img
            src="/logo.png"
            alt="Project Pyros mission patch"
            width={40}
            height={40}
            className="launch-loader-patch"
          />
          <p className="launch-loader-wordmark">
            PROJECT PYROS <span className="launch-loader-slash">{'//'}</span> NASA SPACE APPS CHALLENGE
          </p>
        </div>

        <div
          ref={loadBarRef}
          id="load-bar"
          role="progressbar"
          aria-label="Loading"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={0}
          className="launch-loader-progress"
        >
          <div className="launch-loader-meta">
            <span ref={loadLabelRef} id="load-label" className="launch-loader-stage">
              LOADING ASSETS
            </span>
            <span ref={loadPctRef} id="load-pct" className="launch-loader-pct">
              00%
            </span>
          </div>
          <div className="launch-loader-track">
            <div
              ref={loadFillRef}
              id="load-fill"
              className={`launch-loader-fill ${isCompleteVisual ? 'complete' : ''}`}
              style={{ transform: 'scaleX(0)' }}
            />
          </div>
        </div>
        <p ref={loadAnnounceRef} className="launch-loader-sr-only" id="load-announce" aria-live="polite" />
      </div>

      <button
        type="button"
        id="btn-intro-skip"
        className="launch-loader-skip"
        onClick={triggerExit}
      >
        <span>Skip</span>
        <kbd className="launch-loader-skip-kbd">ESC</kbd>
      </button>
    </div>
  );
}
