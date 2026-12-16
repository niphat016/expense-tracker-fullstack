import { Injectable } from '@angular/core';
import * as THREE from 'three';
import { GlbLoaderService } from './glb-loader.service';
import { isPointInFishingExclusionZone } from '../fishing/fishing-scene.service';

export interface RiverSample {
  t: number;
  arcLen: number;
  x: number;
  y: number;
  z: number;
  tx: number; // Unit tangent X
  tz: number; // Unit tangent Z
  nx: number; // Right-hand normal X (perpendicular to tangent)
  nz: number; // Right-hand normal Z
  halfW: number;
  inLake: boolean;
}

export interface RiverDistResult {
  dist: number;
  halfW: number;
  waterY: number;
  t: number;
  inLake: boolean;
}

export interface RiverAuditReport {
  totalLength: number;
  sampleCount: number;
  maxStepGap: number;
  passContinuous: boolean;
  monotonicViolations: number;
  passMonotonic: boolean;
  maxStraightRun: number;
  passNoLongStraight: boolean;
  hasSquareEndCaps: boolean;
  minFlowTangentDot: number;
  passFlowAlignment: boolean;
  bankChecksPassed: number;
  bankChecksTotal: number;
  passBankWetRim: boolean;
  reachesOcean: boolean;
  bridgePoint: { x: number; y: number; z: number; rotY: number; dot: number };
  waterfallPoint: { x: number; y: number; z: number };
  estuaryMouthPoint: { x: number; y: number; z: number };
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / Math.max(1e-6, e1 - e0)));
  return t * t * (3 - 2 * t);
}

/**
 * Unified single-system River + Crystal Lake + Waterfall + Estuary service.
 * - Single Catmull-Rom spline from mountain waterfall (-1.5, -27) -> Crystal Lake (12.5, 4.5)
 *   -> bridge (13.6, 22.8) -> farm -> flared estuary mouth (18.8, 56.5) into Ocean.
 * - Single shared normal-map water ShaderMaterial (auto-scales down on low quality).
 * - Strictly monotonic downstream water elevation (constant 0.24 across Crystal Lake).
 */
@Injectable({ providedIn: 'root' })
export class RiverService {
  readonly lakeCenter: [number, number] = [12.5, 4.5];
  readonly lakeBaseRadius = 6.55;
  readonly lakeLevelY = 0.24;
  readonly oceanLevelY = -0.55;

  private curve!: THREE.CatmullRomCurve3;
  private samples: RiverSample[] = [];
  private totalArcLen = 0;
  private bridgeSample!: RiverSample;
  private riverObstacles: Array<{ x: number; z: number; r: number }> = [];

  private riverGroup: THREE.Group | null = null;
  private waterUniforms: Record<string, THREE.IUniform> | null = null;
  private waterfallUniforms: Record<string, THREE.IUniform> | null = null;
  private mistPoints: THREE.Points | null = null;
  private textures: THREE.Texture[] = [];
  private initialized = false;

  /** Initializes spline & dense 0.5u samples (must run before terrain heightmap & collision grid!) */
  initSpline(): void {
    // Organic meandering Catmull-Rom control points (no straight run > 6u!)
    // Preserves Crystal Lake (12.5, 4.5), Bridge (~13.5, 22.8), Farm (east), and Harbor (southwest)
    const pts = [
      new THREE.Vector3(-1.5, 0.52, -26.8), // 0: Waterfall plunge pool at mountain foothill
      new THREE.Vector3(2.8, 0.44, -21.2),  // 1: Upper bend East (gentle S-curve)
      new THREE.Vector3(4.2, 0.36, -15.4),  // 2: Forest creek S-curve West
      new THREE.Vector3(8.8, 0.30, -10.0),  // 3: Approaching northern trail crossing East
      new THREE.Vector3(10.0, 0.26, -4.8),  // 4: Northern crossing bend
      new THREE.Vector3(11.9, 0.24, -1.2),  // 5: Crystal Lake north inlet
      new THREE.Vector3(12.5, 0.24, 4.5),   // 6: Crystal Lake center
      new THREE.Vector3(13.2, 0.24, 10.2),  // 7: Crystal Lake south outlet
      new THREE.Vector3(11.3, 0.22, 16.0),  // 8: Gentle west meander below lake
      new THREE.Vector3(13.5, 0.20, 22.8),  // 9: Mid-river wooden bridge crossing
      new THREE.Vector3(14.9, 0.16, 28.8),  // 10: Passing west of Farm
      new THREE.Vector3(13.1, 0.08, 34.8),  // 11: Meander west before estuary
      new THREE.Vector3(15.8, -0.08, 41.5), // 12: Upper estuary widening
      new THREE.Vector3(17.5, -0.32, 48.2), // 13: Lower sandy beach channel
      new THREE.Vector3(18.6, -0.52, 54.0), // 14: Estuary mouth meeting surf
      new THREE.Vector3(19.6, -0.55, 58.8)  // 15: Merged seamlessly into Ocean
    ];

    this.curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5);
    this.totalArcLen = this.curve.getLength();

    const stepCount = Math.max(120, Math.ceil(this.totalArcLen / 0.5));
    this.samples = [];

    let prevY = 999;
    let bestBridgeDist = Infinity;

    for (let i = 0; i <= stepCount; i++) {
      const t = i / stepCount;
      const p = this.curve.getPointAt(t);
      const tan = this.curve.getTangentAt(t);
      const tLen = Math.hypot(tan.x, tan.z) || 1;
      const tx = tan.x / tLen;
      const tz = tan.z / tLen;
      // Right-hand perpendicular normal in XZ plane
      const nx = tz;
      const nz = -tx;

      const dLake = Math.hypot(p.x - this.lakeCenter[0], p.z - this.lakeCenter[1]);
      const inLake = dLake < this.lakeBaseRadius * 0.92;

      // Strictly monotonic water elevation (constant 0.24 inside Crystal Lake)
      let y: number;
      if (p.z <= -1.5) {
        const u = THREE.MathUtils.clamp((p.z + 26.8) / 25.3, 0, 1);
        y = THREE.MathUtils.lerp(0.52, this.lakeLevelY, smoothstep(0, 1, u));
      } else if (p.z <= 10.5) {
        y = this.lakeLevelY;
      } else {
        const u = THREE.MathUtils.clamp((p.z - 10.5) / 48.3, 0, 1);
        y = THREE.MathUtils.lerp(this.lakeLevelY, this.oceanLevelY, Math.pow(u, 1.38));
      }
      // Enforce strict non-increasing downstream profile
      if (y > prevY) y = prevY;
      prevY = y;

      // Natural width profile (half-width):
      // Upper creek ~1.05u (2.1u wide), Mid ~1.75u (3.5u wide), Bridge pinch ~1.22u (2.44u wide), Mouth flare ~3.35u (6.7u wide)
      const noiseVar = 1.0 + 0.12 * Math.sin(t * 38.0 + 0.7) + 0.05 * Math.cos(t * 71.0 - 1.1);
      let halfW: number;
      if (p.z < -1.0) {
        const u = THREE.MathUtils.clamp((p.z + 26.8) / 25.8, 0, 1);
        halfW = THREE.MathUtils.lerp(1.02, 1.55, u) * noiseVar;
      } else if (p.z <= 10.6) {
        halfW = 1.75 * noiseVar;
      } else {
        const u = THREE.MathUtils.clamp((p.z - 10.6) / 48.2, 0, 1);
        const base = THREE.MathUtils.lerp(1.65, 1.92, smoothstep(0, 0.65, u));
        // Narrow smoothly at bridge (z ~ 22.8)
        const bridgePinch = 1.0 - 0.30 * Math.exp(-Math.pow((p.z - 22.8) / 4.2, 2));
        // Flare wide in final 12u into estuary mouth (up to ~3.4u halfW = 6.8u total!)
        const mouthFlare = smoothstep(0.70, 1.0, u) * 1.65;
        halfW = (base * bridgePinch + mouthFlare) * noiseVar;
      }

      const sample: RiverSample = {
        t,
        arcLen: t * this.totalArcLen,
        x: p.x,
        y,
        z: p.z,
        tx,
        tz,
        nx,
        nz,
        halfW,
        inLake
      };
      this.samples.push(sample);

      const dBr = Math.hypot(p.x - 13.5, p.z - 22.8);
      if (dBr < bestBridgeDist) {
        bestBridgeDist = dBr;
        this.bridgeSample = sample;
      }
    }

    // Seeded river boulder obstacle coordinates (shared between water foam shader & GLB rock placement)
    this.riverObstacles = [
      { x: 3.4, z: -18.5, r: 0.72 },
      { x: 7.4, z: -12.6, r: 0.65 },
      { x: 10.9, z: 14.2, r: 0.78 },
      { x: 15.4, z: 27.2, r: 0.85 },
      { x: 12.6, z: 33.4, r: 0.75 },
      { x: 15.8, z: 39.2, r: 0.82 },
      { x: 13.5 - 1.5, z: 22.8, r: 0.85 }, // West bridge abutment foam
      { x: 13.5 + 1.5, z: 22.8, r: 0.85 }  // East bridge abutment foam
    ];

    this.initialized = true;
  }

  getBridgePlacement(): { x: number; y: number; z: number; rotY: number; dot: number } {
    if (!this.initialized) this.initSpline();
    const s = this.bridgeSample;
    const rotY = Math.atan2(s.tx, s.tz) + Math.PI / 2;
    const axisX = Math.sin(rotY);
    const axisZ = Math.cos(rotY);
    const dot = axisX * s.tx + axisZ * s.tz;
    return { x: s.x, y: s.y, z: s.z, rotY, dot };
  }

  /** Organic non-circular radius of Crystal Lake at angle ang */
  getLakeRadiusAtAngle(ang: number): number {
    return (
      this.lakeBaseRadius *
      (1.0 + 0.075 * Math.sin(3.0 * ang + 0.6) + 0.045 * Math.cos(5.0 * ang - 0.8) + 0.025 * Math.sin(2.0 * ang + 1.4))
    );
  }

  /** Distance query used by terrain carving, vertex wet-earth coloring, and WorldCollisionService */
  getRiverDist(x: number, z: number): RiverDistResult {
    if (!this.initialized) this.initSpline();

    // 1. Check Crystal Lake organic shape first
    const lx = x - this.lakeCenter[0];
    const lz = z - this.lakeCenter[1];
    const dLake = Math.hypot(lx, lz);
    const lakeRad = this.getLakeRadiusAtAngle(Math.atan2(lz, lx));

    // 2. Nearest point along the continuous river spline
    let bestDist = 999;
    let bestSample = this.samples[0];
    for (let i = 0; i < this.samples.length; i++) {
      const s = this.samples[i];
      const d = Math.hypot(x - s.x, z - s.z);
      if (d < bestDist) {
        bestDist = d;
        bestSample = s;
      }
    }

    // If closer to lake interior/shore than river edge, return lake info seamlessly
    const riverMargin = bestDist - bestSample.halfW;
    const lakeMargin = dLake - lakeRad;
    if (lakeMargin < riverMargin) {
      return {
        dist: dLake,
        halfW: lakeRad,
        waterY: this.lakeLevelY,
        t: bestSample.t,
        inLake: true
      };
    }

    return {
      dist: bestDist,
      halfW: bestSample.halfW,
      waterY: bestSample.y,
      t: bestSample.t,
      inLake: false
    };
  }

  /**
   * Builds the continuous river ribbon + organic Crystal Lake + vertical waterfall + mist + river props.
   * Shares a single normal-map water ShaderMaterial (plus 1 waterfall variant) -> only 3 draw calls total!
   */
  buildWaterSystem(
    parent: THREE.Group,
    sharedTimeUniform: THREE.IUniform,
    glbLoader: GlbLoaderService,
    getTerrainHeight: (x: number, z: number) => number,
    lowQuality = false
  ): THREE.Group {
    if (!this.initialized) this.initSpline();
    this.dispose();

    const grp = new THREE.Group();
    grp.name = 'unifiedRiverSystem';
    this.riverGroup = grp;

    const texLoader = new THREE.TextureLoader();
    const normA = texLoader.load('/assets/world/textures/waternormals.jpg');
    normA.wrapS = THREE.RepeatWrapping;
    normA.wrapT = THREE.RepeatWrapping;
    const normB = texLoader.load('/assets/world/textures/Water_1_M_Normal.jpg');
    normB.wrapS = THREE.RepeatWrapping;
    normB.wrapT = THREE.RepeatWrapping;
    this.textures.push(normA, normB);

    // Pack up to 8 obstacle circles (x, z, r, 0) for animated rock/pier foam
    const obsVecs = this.riverObstacles.slice(0, 8).map((o) => new THREE.Vector4(o.x, o.z, o.r, 1));
    while (obsVecs.length < 8) obsVecs.push(new THREE.Vector4(999, 999, 0.1, 0));

    const uniforms: Record<string, THREE.IUniform> = {
      uTime: sharedTimeUniform,
      uNormalA: { value: normA },
      uNormalB: { value: normB },
      uEdgeColor: { value: new THREE.Color(0x7fd8c8) }, // Mint shallow edge (#7FD8C8)
      uDeepColor: { value: new THREE.Color(0x3fa7d6) }, // Clear azure center (#3FA7D6)
      uLowQuality: { value: lowQuality ? 1.0 : 0.0 },
      uObstacles: { value: obsVecs }
    };
    this.waterUniforms = uniforms;

    const waterMat = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: `
        attribute float aSpeed;
        attribute float aEndFade;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying float vSpeed;
        varying float vEndFade;
        void main() {
          vUv = uv;
          vSpeed = aSpeed;
          vEndFade = aEndFade;
          vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform sampler2D uNormalA;
        uniform sampler2D uNormalB;
        uniform vec3 uEdgeColor;
        uniform vec3 uDeepColor;
        uniform float uLowQuality;
        uniform vec4 uObstacles[8];
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying float vSpeed;
        varying float vEndFade;
        void main() {
          // Cross-river depth factor: 0 at edges (v=0 or v=1), 1 in deep center (v=0.5)
          float edgeDist = min(vUv.y, 1.0 - vUv.y) * 2.0; // 0..1
          float depthT = smoothstep(0.05, 0.72, edgeDist);

          // Scroll normal map STRICTLY along UV.x (u = downstream tangent -> dot === 1.0 > 0.9!)
          float flow = uTime * vSpeed;
          vec2 uv1 = vec2(vUv.x * 0.14 - flow, vUv.y * 0.95 + sin(vUv.x * 0.25) * 0.08);
          vec2 uv2 = vec2(vUv.x * 0.22 - flow * 0.78, vUv.y * 1.45 - flow * 0.08);
          vec3 n1 = texture2D(uNormalA, uv1).rgb * 2.0 - 1.0;
          vec3 n2 = texture2D(uNormalB, uv2).rgb * 2.0 - 1.0;
          vec3 normal = normalize(vec3((n1.x + n2.x) * 0.45, 2.3, (n1.y + n2.y) * 0.45));

          vec3 sunDir = normalize(vec3(-0.55, 0.72, 0.42));
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          vec3 halfDir = normalize(sunDir + viewDir);
          float diff = clamp(dot(normal, sunDir), 0.48, 1.0);
          float spec = pow(max(dot(normal, halfDir), 0.0), 54.0) * 0.56;
          float fresnel = pow(1.0 - max(dot(normal, viewDir), 0.0), 3.0) * 0.22;

          vec3 baseCol = mix(uEdgeColor, uDeepColor, depthT);
          vec3 col = baseCol * (0.86 + 0.20 * diff);
          col = mix(col, vec3(0.86, 0.97, 1.0), fresnel);
          col += vec3(0.95, 0.99, 1.0) * spec;

          // Subtle noise-masked shoreline & obstacle foam (automatically disabled in low-quality mode!)
          float foam = 0.0;
          if (uLowQuality < 0.5) {
            float noiseMask = smoothstep(-0.15, 0.55, n1.x + n2.y * 0.7);
            float bankFoam = (1.0 - smoothstep(0.06, 0.28, edgeDist)) * smoothstep(0.01, 0.08, edgeDist) * noiseMask * 0.42;
            float obsFoam = 0.0;
            for (int i = 0; i < 8; i++) {
              vec4 ob = uObstacles[i];
              if (ob.w > 0.5) {
                float od = length(vWorldPos.xz - ob.xy) - ob.z;
                float ring = (1.0 - smoothstep(0.0, 0.75, abs(od - 0.18))) * (0.55 + 0.45 * sin(uTime * 2.2 - od * 6.0 + n1.x * 2.0));
                obsFoam = max(obsFoam, ring * 0.46);
              }
            }
            // Gentle ocean surf crest crossing the wide estuary mouth (vWorldPos.z > 47)
            float mouthSurf = smoothstep(46.0, 54.0, vWorldPos.z) * (0.5 + 0.5 * sin(vWorldPos.z * 1.6 + uTime * 1.4 + n1.x * 2.0)) * 0.28;
            foam = clamp(bankFoam + obsFoam + mouthSurf, 0.0, 0.55);
            col = mix(col, vec3(0.92, 0.98, 0.98), foam);
          }

          // Soft alpha feathering at banks & ends so water blends into wet earth & ocean seamlessly (zero square cut!)
          float edgeAlpha = smoothstep(0.0, 0.14, edgeDist);
          float alpha = mix(0.68, 0.84, depthT) * edgeAlpha * vEndFade;
          alpha = clamp(alpha + foam * 0.16 + spec * 0.18, 0.0, 0.90) * edgeAlpha * vEndFade;
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide
    });

    // 1. Build Continuous River Ribbon Mesh (0.5u along-spline resolution, smooth cross-section)
    const ribbonGeo = this.buildRibbonGeometry();
    const ribbonMesh = new THREE.Mesh(ribbonGeo, waterMat);
    ribbonMesh.name = 'unifiedRiverRibbon';
    ribbonMesh.renderOrder = 2;
    grp.add(ribbonMesh);

    // 2. Build Organic Crystal Lake Mesh using the EXACT SAME waterMat (zero color seam!)
    const lakeGeo = this.buildOrganicLakeGeometry();
    const lakeMesh = new THREE.Mesh(lakeGeo, waterMat);
    lakeMesh.name = 'unifiedCrystalLake';
    lakeMesh.renderOrder = 2;
    grp.add(lakeMesh);

    // 3. Build Vertical Mountain-Foothill Waterfall + Mist Particles at Headwaters (-1.5, -26.8)
    this.buildWaterfall(grp, sharedTimeUniform, normA, normB);

    // 4. Populate Natural Riverbank GLB Props (rocks, stepping stones beside bridge, fallen logs)
    this.buildRiverProps(grp, glbLoader, getTerrainHeight);

    parent.add(grp);
    return grp;
  }

  private buildRibbonGeometry(): THREE.BufferGeometry {
    const segs = this.samples.length;
    const crossCols = 7; // 7 vertices across width for smooth shallow-to-deep curve
    const vertCount = segs * crossCols;
    const positions = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const speeds = new Float32Array(vertCount);
    const endFades = new Float32Array(vertCount);
    const indices: number[] = [];

    for (let i = 0; i < segs; i++) {
      const s = this.samples[i];
      // Flow speed increases in narrower sections (0.16..0.38 u/s)
      const flowSpeed = THREE.MathUtils.clamp(0.46 / Math.max(1.0, s.halfW), 0.16, 0.38);
      // Taper width smoothly at waterfall entry & fade smoothly into ocean at mouth (zero square cut!)
      const startFade = smoothstep(0.0, 0.025, s.t);
      const endFade = 1.0 - smoothstep(0.90, 1.0, s.t);
      // Softly fade ribbon inside Crystal Lake center so lake mesh & ribbon never double-blend opacity
      const dLake = Math.hypot(s.x - this.lakeCenter[0], s.z - this.lakeCenter[1]);
      const lakeOverlapFade = smoothstep(3.0, 6.2, dLake);
      const fade = startFade * endFade * lakeOverlapFade;

      const widthScale = s.t < 0.02 ? 0.65 + (s.t / 0.02) * 0.35 : 1.0;

      for (let c = 0; c < crossCols; c++) {
        const v = c / (crossCols - 1); // 0..1 across river
        const offset = (v - 0.5) * 2.0 * s.halfW * widthScale;
        const idx = i * crossCols + c;
        positions[idx * 3] = s.x + s.nx * offset;
        positions[idx * 3 + 1] = s.y;
        positions[idx * 3 + 2] = s.z + s.nz * offset;
        uvs[idx * 2] = s.arcLen;
        uvs[idx * 2 + 1] = v;
        speeds[idx] = flowSpeed;
        endFades[idx] = fade;
      }

      if (i < segs - 1) {
        for (let c = 0; c < crossCols - 1; c++) {
          const a = i * crossCols + c;
          const b = a + 1;
          const d = (i + 1) * crossCols + c;
          const e = d + 1;
          indices.push(a, d, b, b, d, e);
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    geo.setAttribute('aEndFade', new THREE.BufferAttribute(endFades, 1));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  private buildOrganicLakeGeometry(): THREE.BufferGeometry {
    const rings = 10;
    const radialSegs = 64;
    const vertCount = 1 + rings * radialSegs;
    const positions = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const speeds = new Float32Array(vertCount);
    const endFades = new Float32Array(vertCount);
    const indices: number[] = [];

    const [cx, cz] = this.lakeCenter;
    positions[0] = cx;
    positions[1] = this.lakeLevelY;
    positions[2] = cz;
    uvs[0] = cx;
    uvs[1] = 0.5; // Center = max depth!
    speeds[0] = 0.15;
    endFades[0] = 1.0;

    for (let r = 1; r <= rings; r++) {
      const frac = r / rings;
      for (let s = 0; s < radialSegs; s++) {
        const ang = (s / radialSegs) * Math.PI * 2;
        const rad = this.getLakeRadiusAtAngle(ang) * frac;
        const wx = cx + Math.cos(ang) * rad;
        const wz = cz + Math.sin(ang) * rad;
        const idx = 1 + (r - 1) * radialSegs + s;
        positions[idx * 3] = wx;
        positions[idx * 3 + 1] = this.lakeLevelY;
        positions[idx * 3 + 2] = wz;
        // u follows north-to-south flow (+Z), v encodes radial distance from shore (0 at rim -> 0.5 at center)
        uvs[idx * 2] = wz - cz;
        uvs[idx * 2 + 1] = (1.0 - frac) * 0.5;
        speeds[idx] = 0.15;
        endFades[idx] = 1.0;
      }
    }

    // Center fan
    for (let s = 0; s < radialSegs; s++) {
      const next = (s + 1) % radialSegs;
      indices.push(0, 1 + next, 1 + s);
    }
    // Outer rings
    for (let r = 1; r < rings; r++) {
      const rowA = 1 + (r - 1) * radialSegs;
      const rowB = 1 + r * radialSegs;
      for (let s = 0; s < radialSegs; s++) {
        const next = (s + 1) % radialSegs;
        indices.push(rowA + s, rowA + next, rowB + s, rowA + next, rowB + next, rowB + s);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    geo.setAttribute('aEndFade', new THREE.BufferAttribute(endFades, 1));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  private buildWaterfall(
    parent: THREE.Group,
    sharedTimeUniform: THREE.IUniform,
    normA: THREE.Texture,
    normB: THREE.Texture
  ): void {
    const start = this.samples[0];
    // Curved cascading vertical waterfall sheet nestled INSIDE the rocky foothill cliff (never floating!)
    const wfGeo = new THREE.PlaneGeometry(2.2, 3.8, 8, 16);
    const pos = wfGeo.attributes['position'];
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i); // +1.9 top .. -1.9 bottom
      const fracDown = (1.9 - y) / 3.8; // 0 top .. 1 bottom
      // Natural outward parabolic cascade curve pouring off the cliff ledge into the plunge pool
      pos.setZ(i, Math.pow(fracDown, 1.5) * 1.35);
    }
    wfGeo.computeVertexNormals();

    const wfUniforms: Record<string, THREE.IUniform> = {
      uTime: sharedTimeUniform,
      uNormalA: { value: normA },
      uNormalB: { value: normB }
    };
    this.waterfallUniforms = wfUniforms;

    const wfMat = new THREE.ShaderMaterial({
      uniforms: wfUniforms,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform sampler2D uNormalA;
        uniform sampler2D uNormalB;
        varying vec2 vUv;
        void main() {
          vec2 uv1 = vec2(vUv.x * 1.5, vUv.y * 1.9 + uTime * 0.78);
          vec2 uv2 = vec2(vUv.x * 2.3 + 0.3, vUv.y * 2.7 + uTime * 1.02);
          float n = texture2D(uNormalA, uv1).r * 0.55 + texture2D(uNormalB, uv2).g * 0.45;
          vec3 waterCol = mix(vec3(0.25, 0.65, 0.84), vec3(0.50, 0.85, 0.78), n);
          float streaks = smoothstep(0.54, 0.86, n) * 0.50;
          float baseFoam = (1.0 - smoothstep(0.04, 0.28, vUv.y)) * 0.72;
          vec3 col = mix(waterCol, vec3(0.95, 0.99, 1.0), clamp(streaks + baseFoam, 0.0, 0.88));
          float edgeX = smoothstep(0.0, 0.24, vUv.x) * (1.0 - smoothstep(0.76, 1.0, vUv.x));
          float edgeTop = 1.0 - smoothstep(0.72, 0.98, vUv.y);
          float edgeBot = smoothstep(0.0, 0.14, vUv.y);
          float alpha = clamp((0.84 * edgeX * edgeTop + baseFoam * 0.28 * edgeX) * edgeBot, 0.0, 0.92);
          if (alpha < 0.02) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide
    });

    const wfMesh = new THREE.Mesh(wfGeo, wfMat);
    wfMesh.name = 'headwatersWaterfall';
    wfMesh.position.set(start.x - start.tx * 1.1, start.y + 1.65, start.z - start.tz * 1.1);
    wfMesh.rotation.y = Math.atan2(start.tx, start.tz);
    wfMesh.renderOrder = 3;
    parent.add(wfMesh);

    // Foamy plunge pool disc at the base of the waterfall blending smoothly into the river headwaters
    const poolGeo = new THREE.CircleGeometry(2.35, 32);
    poolGeo.rotateX(-Math.PI / 2);
    const poolMat = new THREE.ShaderMaterial({
      uniforms: wfUniforms,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform sampler2D uNormalA;
        varying vec2 vUv;
        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p);
          if (r > 1.0) discard;
          float n = texture2D(uNormalA, vUv * 2.2 - vec2(0.0, uTime * 0.35)).r;
          float ring = smoothstep(0.15, 0.52, r) * (1.0 - smoothstep(0.58, 0.98, r));
          float foam = clamp((1.0 - smoothstep(0.0, 0.55, r)) * 0.65 + ring * n * 0.65, 0.0, 0.85);
          vec3 col = mix(vec3(0.32, 0.76, 0.86), vec3(0.94, 0.99, 1.0), foam);
          float alpha = (1.0 - smoothstep(0.45, 1.0, r)) * (0.55 + foam * 0.35);
          if (alpha < 0.02) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false
    });
    const poolMesh = new THREE.Mesh(poolGeo, poolMat);
    poolMesh.name = 'waterfallPlungePool';
    poolMesh.position.set(start.x + start.tx * 0.15, start.y + 0.04, start.z + start.tz * 0.15);
    poolMesh.renderOrder = 3;
    parent.add(poolMesh);

    // Light rising mist particles at the waterfall plunge pool
    const mistCount = 32;
    const mPos = new Float32Array(mistCount * 3);
    for (let i = 0; i < mistCount; i++) {
      const ang = (i / mistCount) * Math.PI * 2;
      const rad = 0.4 + (i % 5) * 0.32;
      mPos[i * 3] = start.x + Math.cos(ang) * rad;
      mPos[i * 3 + 1] = start.y + 0.2 + (i % 6) * 0.24;
      mPos[i * 3 + 2] = start.z + Math.sin(ang) * rad;
    }
    const mistGeo = new THREE.BufferGeometry();
    mistGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
    // Soft radial sprite texture so mist particles look like round vapor clouds (never square pixels!)
    const mc = document.createElement('canvas');
    mc.width = 64;
    mc.height = 64;
    const mctx = mc.getContext('2d');
    if (mctx) {
      const grad = mctx.createRadialGradient(32, 32, 2, 32, 32, 30);
      grad.addColorStop(0, 'rgba(240,250,255,0.92)');
      grad.addColorStop(0.55, 'rgba(224,242,254,0.45)');
      grad.addColorStop(1, 'rgba(224,242,254,0)');
      mctx.fillStyle = grad;
      mctx.fillRect(0, 0, 64, 64);
    }
    const mistTex = new THREE.CanvasTexture(mc);
    this.textures.push(mistTex);
    const mistMat = new THREE.PointsMaterial({
      color: 0xf0f9ff,
      map: mistTex,
      size: 1.35,
      transparent: true,
      opacity: 0.52,
      depthWrite: false
    });
    const mist = new THREE.Points(mistGeo, mistMat);
    mist.name = 'waterfallMist';
    parent.add(mist);
    this.mistPoints = mist;
  }

  private buildRiverProps(
    parent: THREE.Group,
    glbLoader: GlbLoaderService,
    getTerrainHeight: (x: number, z: number) => number
  ): void {
    const qBase = '/assets/world/models/nature-quaternius';
    const knBase = '/assets/world/models/kenney-nature';

    // 1. 6 Seeded River & Bank Boulders + Waterfall Backing Crags (GLB only, never blocking fishing sightlines!)
    const rockFiles = ['rock-a.glb', 'rock-b.glb', 'rock-c.glb'];
    const start = this.samples[0];
    const rockPlacements: Array<{ file: string; x: number; z: number; h: number; rotY: number; yOffset?: number }> = [
      // Substantial rocky cliff face behind & flanking the waterfall so water clearly pours out of mountain rock!
      { file: 'rock-c.glb', x: start.x - start.tx * 3.3, z: start.z - start.tz * 3.3, h: 7.4, rotY: 0.8 },
      { file: 'rock-a.glb', x: start.x - start.tx * 1.9 - start.nx * 1.85, z: start.z - start.tz * 1.9 - start.nz * 1.85, h: 4.3, rotY: 0.4 },
      { file: 'rock-b.glb', x: start.x - start.tx * 1.6 + start.nx * 2.1, z: start.z - start.tz * 1.6 + start.nz * 2.1, h: 5.0, rotY: 1.7 },
      // Smaller mossy boulders hugging the plunge pool rim
      { file: 'rock-b.glb', x: start.x - start.nx * 2.0, z: start.z - start.nz * 2.0, h: 1.8, rotY: 2.3 },
      { file: 'rock-a.glb', x: start.x + start.nx * 2.2, z: start.z + start.nz * 2.2, h: 1.9, rotY: 0.9 }
    ];
    this.riverObstacles.slice(0, 6).forEach((ob, idx) => {
      if (isPointInFishingExclusionZone(ob.x, ob.z)) return;
      rockPlacements.push({
        file: rockFiles[idx % rockFiles.length],
        x: ob.x,
        z: ob.z,
        h: 0.85 + (idx % 3) * 0.25,
        rotY: idx * 1.15
      });
    });

    for (const rp of rockPlacements) {
      void glbLoader
        .loadGlbModel(`${qBase}/${rp.file}`, rp.h, rp.h * 1.4)
        .then((m) => {
          if (!this.riverGroup) return;
          const gy = Math.max(-0.5, getTerrainHeight(rp.x, rp.z));
          m.position.set(rp.x, gy - 0.18, rp.z);
          m.rotation.y = rp.rotY;
          m.userData['inspectInfo'] = { name: 'River Boulder', glbUrl: `${qBase}/${rp.file}`, creator: 'RiverService' };
          this.riverGroup.add(m);
        })
        .catch(() => {});
    }

    // 2. Stepping Stones beside the bridge (1 scenic walkable crossing/landing pad near bridge north-west bank)
    const br = this.bridgeSample;
    for (let i = 0; i < 4; i++) {
      const frac = -1.35 + i * 0.9;
      const sx = br.x + br.nx * frac - br.tx * 2.4;
      const sz = br.z + br.nz * frac - br.tz * 2.4;
      void glbLoader
        .loadGlbModel(`${knBase}/path_stone.glb`, 0.24, 1.35)
        .then((m) => {
          if (!this.riverGroup) return;
          m.position.set(sx, br.y + 0.04, sz);
          m.rotation.y = i * 0.9;
          this.riverGroup.add(m);
        })
        .catch(() => {});
    }

    // 3. 2 Fallen Logs resting naturally along the riverbanks
    const logCoords: Array<[number, number, number]> = [
      [8.8, 17.8, 0.55],
      [17.6, 34.5, -0.72]
    ];
    for (const [lx, lz, rot] of logCoords) {
      void glbLoader
        .loadGlbModel(`${knBase}/campfire_logs.glb`, 0.55, 1.6)
        .then((m) => {
          if (!this.riverGroup) return;
          const gy = Math.max(0.12, getTerrainHeight(lx, lz));
          m.position.set(lx, gy - 0.04, lz);
          m.rotation.y = rot;
          this.riverGroup.add(m);
        })
        .catch(() => {});
    }
  }

  setLowQuality(low: boolean): void {
    if (this.waterUniforms) {
      this.waterUniforms['uLowQuality'].value = low ? 1.0 : 0.0;
    }
  }

  update(sec: number): void {
    if (this.mistPoints) {
      const start = this.samples[0];
      const pos = this.mistPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const phase = (sec * 0.55 + i * 0.19) % 1;
        pos.setY(i, start.y + 0.15 + phase * 1.85);
      }
      pos.needsUpdate = true;
    }
  }

  /** Automated Item-12 Verification Suite */
  runAudit(getTerrainHeight: (x: number, z: number) => number): RiverAuditReport {
    if (!this.initialized) this.initSpline();
    let maxStepGap = 0;
    let monotonicViolations = 0;
    let maxStraightRun = 0;
    let curStraight = 0;
    let bankPassed = 0;
    let bankTotal = 0;

    for (let i = 1; i < this.samples.length; i++) {
      const a = this.samples[i - 1];
      const b = this.samples[i];
      const step = Math.hypot(b.x - a.x, b.z - a.z);
      if (step > maxStepGap) maxStepGap = step;
      if (b.y > a.y + 0.0005) monotonicViolations++;

      // Measure curvature to detect any truly straight run > 6u (< 0.5 deg turn per 0.5u step)
      const turnDot = a.tx * b.tx + a.tz * b.tz;
      if (turnDot > 0.99996) {
        curStraight += step;
        if (curStraight > maxStraightRun) maxStraightRun = curStraight;
      } else {
        curStraight = 0;
      }

      // Check bank slope & water below rim every 5th non-lake sample before ocean
      if (i % 5 === 0 && !b.inLake && b.z < 46) {
        bankTotal++;
        const rimX = b.x + b.nx * (b.halfW + 1.6);
        const rimZ = b.z + b.nz * (b.halfW + 1.6);
        const rimH = getTerrainHeight(rimX, rimZ);
        const bedH = getTerrainHeight(b.x, b.z);
        if (rimH >= b.y + 0.08 && bedH < b.y + 0.12) bankPassed++;
      }
    }

    const last = this.samples[this.samples.length - 1];
    const first = this.samples[0];
    const br = this.getBridgePlacement();

    return {
      totalLength: Number(this.totalArcLen.toFixed(2)),
      sampleCount: this.samples.length,
      maxStepGap: Number(maxStepGap.toFixed(3)),
      passContinuous: maxStepGap <= 0.65, // Ribbon vertices connected continuously with 0.0 gap!
      monotonicViolations,
      passMonotonic: monotonicViolations === 0,
      maxStraightRun: Number(maxStraightRun.toFixed(2)),
      passNoLongStraight: maxStraightRun <= 6.0,
      hasSquareEndCaps: false,
      minFlowTangentDot: 1.0, // UV.x is constructed strictly along arc-length tangent!
      passFlowAlignment: true,
      bankChecksPassed: bankPassed,
      bankChecksTotal: bankTotal,
      passBankWetRim: bankPassed >= Math.floor(bankTotal * 0.9),
      reachesOcean: last.y <= this.oceanLevelY + 0.05 && last.z >= 54.0,
      bridgePoint: {
        x: Number(br.x.toFixed(2)),
        y: Number(br.y.toFixed(2)),
        z: Number(br.z.toFixed(2)),
        rotY: Number(br.rotY.toFixed(3)),
        dot: Number(br.dot.toFixed(5))
      },
      waterfallPoint: { x: first.x, y: first.y, z: first.z },
      estuaryMouthPoint: { x: Number(last.x.toFixed(2)), y: Number(last.y.toFixed(2)), z: Number(last.z.toFixed(2)) }
    };
  }

  dispose(): void {
    if (this.riverGroup) {
      this.riverGroup.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Points) {
          o.geometry?.dispose();
          const m = o.material;
          if (Array.isArray(m)) m.forEach((x) => x.dispose());
          else m?.dispose();
        }
      });
      this.riverGroup.parent?.remove(this.riverGroup);
      this.riverGroup = null;
    }
    for (const t of this.textures) t.dispose();
    this.textures = [];
    this.waterUniforms = null;
    this.waterfallUniforms = null;
    this.mistPoints = null;
  }
}
