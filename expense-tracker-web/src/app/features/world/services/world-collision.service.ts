import { Injectable, signal } from '@angular/core';
import { ActiveFishingSpotId, FISHING_SPOTS, FishingSpotConfig } from '../fishing/fishing.config';

export const COLLISION_CELL_SIZE = 0.5;
export const COLLISION_MIN = -98;
export const COLLISION_MAX = 98;
export const COLLISION_GRID_DIM = Math.round((COLLISION_MAX - COLLISION_MIN) / COLLISION_CELL_SIZE); // 392
export const PLAYER_COLLISION_RADIUS = 0.4;

export const CELL_WALKABLE = 0;
export const CELL_BLOCKED_WATER = 1;
export const CELL_BLOCKED_SOLID = 2;
export const CELL_BLOCKED_LOCKED_FOG = 3;

export interface SolidCircleFootprint {
  x: number;
  z: number;
  r: number;
  kind: 'building' | 'tree' | 'rock' | 'mountain' | 'stall' | 'post';
}

export interface SolidRectFootprint {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  kind: 'fence' | 'building' | 'pier-edge';
}

export interface WalkableBridgeOverride {
  cx: number;
  cz: number;
  rotY: number;
  halfLen: number;
  halfWid: number;
}

export interface WorldTriggerZone {
  id: string;
  shape: 'circle' | 'rect';
  x: number;
  z: number;
  radius: number;
  halfW?: number;
  halfD?: number;
  facingYaw?: number;
  labelTh: string;
  actionKind: 'fishing' | 'stall' | 'house' | 'quest';
  spotId?: ActiveFishingSpotId;
  regionCode?: string;
}

export interface WorldCollisionBuildInput {
  getTerrainHeight: (x: number, z: number) => number;
  getRiverDist: (x: number, z: number) => { dist: number; halfW: number };
  oceanSurfaceY: number;
  lakeCenter: [number, number];
  lakeRadius: number;
  solidCircles: SolidCircleFootprint[];
  solidRects: SolidRectFootprint[];
  bridges: WalkableBridgeOverride[];
  walkableRects: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }>;
  lockedSpots: FishingSpotConfig[];
}

export interface PathResult {
  path: Array<[number, number]>;
  goalX: number;
  goalZ: number;
  wasProjected: boolean;
  found: boolean;
}

@Injectable({ providedIn: 'root' })
export class WorldCollisionService {
  readonly cellSize = COLLISION_CELL_SIZE;
  readonly minCoord = COLLISION_MIN;
  readonly maxCoord = COLLISION_MAX;
  readonly dim = COLLISION_GRID_DIM;

  /** Base static walkability grid (without dynamic locked-spot fog) */
  private baseGrid = new Uint8Array(COLLISION_GRID_DIM * COLLISION_GRID_DIM);
  /** Active grid (baseGrid + dynamic locked-spot fog) */
  private activeGrid = new Uint8Array(COLLISION_GRID_DIM * COLLISION_GRID_DIM);

  private built = false;
  private getTerrainHeightFn: (x: number, z: number) => number = () => 0.35;
  private solidCircles: SolidCircleFootprint[] = [];
  private solidRects: SolidRectFootprint[] = [];

  /** Reactive trigger zones table (single source of truth) */
  readonly triggerZones: WorldTriggerZone[] = [
    ...FISHING_SPOTS.filter((s) => !s.comingSoon).map((s) => ({
      id: `trigger_fish_${s.id}`,
      shape: 'circle' as const,
      x: s.standPos[0],
      z: s.standPos[2],
      radius: 2.5,
      facingYaw: s.facingYaw,
      labelTh: `ตกปลาที่นี่ (${s.nameTh})`,
      actionKind: 'fishing' as const,
      spotId: s.id as ActiveFishingSpotId,
      regionCode: s.regionCode
    })),
    {
      id: 'trigger_village_stall',
      shape: 'circle',
      x: -4.8,
      z: 7.8,
      radius: 2.8,
      labelTh: 'เปิดร้านขายปลาของฉัน',
      actionKind: 'stall',
      regionCode: 'emerald-village'
    },
    {
      id: 'trigger_village_plaza',
      shape: 'circle',
      x: -10.0,
      z: 3.0,
      radius: 2.6,
      labelTh: 'ภารกิจหมู่บ้านมรกต',
      actionKind: 'quest',
      regionCode: 'emerald-village'
    }
  ];

  /** Active A* path currently followed by player (read by debug overlay) */
  readonly currentPath = signal<Array<[number, number]>>([]);
  /** Grid version counter so debug overlay redraws when locked spots unlock */
  readonly gridVersion = signal<number>(0);

  isBuilt(): boolean {
    return this.built;
  }

  getActiveGrid(): Uint8Array {
    return this.activeGrid;
  }

  getTerrainHeight(x: number, z: number): number {
    return this.getTerrainHeightFn(x, z);
  }

  worldToGrid(x: number, z: number): { gx: number; gz: number } {
    const gx = Math.floor((x - this.minCoord) / this.cellSize);
    const gz = Math.floor((z - this.minCoord) / this.cellSize);
    return {
      gx: Math.max(0, Math.min(this.dim - 1, gx)),
      gz: Math.max(0, Math.min(this.dim - 1, gz))
    };
  }

  gridToWorld(gx: number, gz: number): [number, number] {
    return [
      this.minCoord + (gx + 0.5) * this.cellSize,
      this.minCoord + (gz + 0.5) * this.cellSize
    ];
  }

  private idx(gx: number, gz: number): number {
    return gz * this.dim + gx;
  }

  private isInsideBridge(x: number, z: number, b: WalkableBridgeOverride): boolean {
    const dx = x - b.cx;
    const dz = z - b.cz;
    const c = Math.cos(-b.rotY);
    const s = Math.sin(-b.rotY);
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    return Math.abs(lx) <= b.halfWid && Math.abs(lz) <= b.halfLen;
  }

  /**
   * Builds the 0.5-unit walkability grid once on island load (cached in Uint8Array).
   */
  buildGrid(input: WorldCollisionBuildInput): void {
    this.getTerrainHeightFn = input.getTerrainHeight;
    this.solidCircles = input.solidCircles;
    this.solidRects = input.solidRects;

    const base = this.baseGrid;
    base.fill(CELL_WALKABLE);

    const [lakeCx, lakeCz] = input.lakeCenter;
    const lakeR2 = (input.lakeRadius + 0.15) * (input.lakeRadius + 0.15);
    // Block all water cells below water level (allowing shallow shore wade up to depth 0.25)
    const waterBlockY = input.oceanSurfaceY + 0.45;
    const halfCell = this.cellSize * 0.5;

    for (let gz = 0; gz < this.dim; gz++) {
      const wz = this.minCoord + (gz + 0.5) * this.cellSize;
      for (let gx = 0; gx < this.dim; gx++) {
        const wx = this.minCoord + (gx + 0.5) * this.cellSize;
        const cellIdx = gz * this.dim + gx;

        // 1. Walkable overrides first (Stone Bridge, Harbor Wooden Pier, Fishing standPos pads)
        let isWalkableOverride = false;
        for (let i = 0; i < input.bridges.length; i++) {
          if (this.isInsideBridge(wx, wz, input.bridges[i])) {
            isWalkableOverride = true;
            break;
          }
        }
        if (!isWalkableOverride) {
          for (let i = 0; i < input.walkableRects.length; i++) {
            const r = input.walkableRects[i];
            if (wx >= r.minX && wx <= r.maxX && wz >= r.minZ && wz <= r.maxZ) {
              isWalkableOverride = true;
              break;
            }
          }
        }
        if (isWalkableOverride) {
          base[cellIdx] = CELL_WALKABLE;
          continue;
        }

        // 2. Water check (Lake + River + Ocean)
        const dLakeSq = (wx - lakeCx) * (wx - lakeCx) + (wz - lakeCz) * (wz - lakeCz);
        if (dLakeSq < lakeR2) {
          base[cellIdx] = CELL_BLOCKED_WATER;
          continue;
        }
        const rv = input.getRiverDist(wx, wz);
        if (rv.dist < rv.halfW + 0.25) {
          base[cellIdx] = CELL_BLOCKED_WATER;
          continue;
        }
        const ty = input.getTerrainHeight(wx, wz);
        if (ty < waterBlockY) {
          base[cellIdx] = CELL_BLOCKED_WATER;
          continue;
        }

        // 3. Solid footprints (conservative cell-center expansion by +halfCell so every point inside footprint is blocked!)
        let blockedSolid = false;
        for (let i = 0; i < input.solidCircles.length; i++) {
          const c = input.solidCircles[i];
          const rr = c.r + halfCell;
          const dx = wx - c.x;
          const dz = wz - c.z;
          if (dx * dx + dz * dz < rr * rr) {
            blockedSolid = true;
            break;
          }
        }
        if (!blockedSolid) {
          for (let i = 0; i < input.solidRects.length; i++) {
            const r = input.solidRects[i];
            if (
              wx >= r.minX - halfCell &&
              wx <= r.maxX + halfCell &&
              wz >= r.minZ - halfCell &&
              wz <= r.maxZ + halfCell
            ) {
              blockedSolid = true;
              break;
            }
          }
        }
        if (blockedSolid) {
          base[cellIdx] = CELL_BLOCKED_SOLID;
        }
      }
    }

    // Guarantee every active fishing spot standPos has a clear walkable pad (radius 0.75u)
    for (const spot of FISHING_SPOTS) {
      if (spot.comingSoon) continue;
      const sx = spot.standPos[0];
      const sz = spot.standPos[2];
      const minG = this.worldToGrid(sx - 0.75, sz - 0.75);
      const maxG = this.worldToGrid(sx + 0.75, sz + 0.75);
      for (let gz = minG.gz; gz <= maxG.gz; gz++) {
        for (let gx = minG.gx; gx <= maxG.gx; gx++) {
          const [wx, wz] = this.gridToWorld(gx, gz);
          if (Math.hypot(wx - sx, wz - sz) <= 0.75) {
            base[this.idx(gx, gz)] = CELL_WALKABLE;
          }
        }
      }
    }

    this.built = true;
    this.updateLockedSpots(input.lockedSpots);
  }

  /** Dynamically applies/clears locked fishing spot fog zones without rebuilding terrain */
  updateLockedSpots(lockedSpots: FishingSpotConfig[]): void {
    if (!this.built) return;
    this.activeGrid.set(this.baseGrid);
    for (const spot of lockedSpots) {
      if (spot.comingSoon) continue;
      // Harbor and Deepsea share the pier; don't block harbor if harbor is unlocked while deepsea is locked
      const cx = (spot.standPos[0] + spot.waterPos[0]) * 0.5;
      const cz = (spot.standPos[2] + spot.waterPos[2]) * 0.5;
      const rad = 2.6;
      const minG = this.worldToGrid(cx - rad, cz - rad);
      const maxG = this.worldToGrid(cx + rad, cz + rad);
      for (let gz = minG.gz; gz <= maxG.gz; gz++) {
        for (let gx = minG.gx; gx <= maxG.gx; gx++) {
          const [wx, wz] = this.gridToWorld(gx, gz);
          if (Math.hypot(wx - cx, wz - cz) <= rad && this.activeGrid[this.idx(gx, gz)] === CELL_WALKABLE) {
            this.activeGrid[this.idx(gx, gz)] = CELL_BLOCKED_LOCKED_FOG;
          }
        }
      }
    }
    this.gridVersion.set(this.gridVersion() + 1);
  }

  getCellAt(x: number, z: number): number {
    if (!this.built) return CELL_WALKABLE;
    if (x < this.minCoord || x >= this.maxCoord || z < this.minCoord || z >= this.maxCoord) {
      return CELL_BLOCKED_WATER;
    }
    const { gx, gz } = this.worldToGrid(x, z);
    return this.activeGrid[this.idx(gx, gz)];
  }

  /** Checks if a circle of `radius` centered at (x, z) is completely walkable */
  isWalkable(x: number, z: number, radius = PLAYER_COLLISION_RADIUS): boolean {
    if (!this.built) return true;
    if (this.getCellAt(x, z) !== CELL_WALKABLE) return false;
    if (radius <= 0.05) return true;
    // Check 8 perimeter points around agent collision circle
    const d = radius * 0.7071;
    return (
      this.getCellAt(x + radius, z) === CELL_WALKABLE &&
      this.getCellAt(x - radius, z) === CELL_WALKABLE &&
      this.getCellAt(x, z + radius) === CELL_WALKABLE &&
      this.getCellAt(x, z - radius) === CELL_WALKABLE &&
      this.getCellAt(x + d, z + d) === CELL_WALKABLE &&
      this.getCellAt(x - d, z + d) === CELL_WALKABLE &&
      this.getCellAt(x + d, z - d) === CELL_WALKABLE &&
      this.getCellAt(x - d, z - d) === CELL_WALKABLE
    );
  }

  /**
   * Smooth wall/shoreline sliding movement:
   * Never penetrates blocked cells; slides cleanly along X or Z edge instead of sticking or vibrating.
   */
  resolveSlideMove(
    curX: number,
    curZ: number,
    nextX: number,
    nextZ: number,
    radius = PLAYER_COLLISION_RADIUS
  ): { x: number; z: number; blocked: boolean } {
    if (!this.built) return { x: nextX, z: nextZ, blocked: false };
    if (this.isWalkable(nextX, nextZ, radius)) {
      return { x: nextX, z: nextZ, blocked: false };
    }
    // Try sliding along X only
    const canX = this.isWalkable(nextX, curZ, radius);
    // Try sliding along Z only
    const canZ = this.isWalkable(curX, nextZ, radius);
    if (canX && !canZ) return { x: nextX, z: curZ, blocked: true };
    if (canZ && !canX) return { x: curX, z: nextZ, blocked: true };
    if (canX && canZ) {
      return Math.abs(nextX - curX) >= Math.abs(nextZ - curZ)
        ? { x: nextX, z: curZ, blocked: true }
        : { x: curX, z: nextZ, blocked: true };
    }
    return { x: curX, z: curZ, blocked: true };
  }

  /** Finds the nearest walkable coordinate to (x, z) via expanding ring search */
  findNearestWalkable(x: number, z: number, radius = PLAYER_COLLISION_RADIUS, maxRings = 48): [number, number] {
    if (!this.built || this.isWalkable(x, z, radius)) return [x, z];
    const start = this.worldToGrid(x, z);
    let bestDistSq = Infinity;
    let bestX = x;
    let bestZ = z;

    for (let ring = 1; ring <= maxRings; ring++) {
      let foundInRing = false;
      for (let dz = -ring; dz <= ring; dz++) {
        for (let dx = -ring; dx <= ring; dx++) {
          if (Math.abs(dx) !== ring && Math.abs(dz) !== ring) continue;
          const gx = start.gx + dx;
          const gz = start.gz + dz;
          if (gx < 0 || gx >= this.dim || gz < 0 || gz >= this.dim) continue;
          if (this.activeGrid[this.idx(gx, gz)] !== CELL_WALKABLE) continue;
          const [wx, wz] = this.gridToWorld(gx, gz);
          if (!this.isWalkable(wx, wz, radius)) continue;
          const dSq = (wx - x) * (wx - x) + (wz - z) * (wz - z);
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestX = wx;
            bestZ = wz;
            foundInRing = true;
          }
        }
      }
      if (foundInRing) return [bestX, bestZ];
    }
    return [-8.0, 4.0]; // Safe Village Plaza fallback
  }

  /** Anti-stuck recovery: if player is inside a blocked cell, relocate to nearest walkable cell */
  recoverIfStuck(x: number, z: number, radius = PLAYER_COLLISION_RADIUS): { x: number; z: number; recovered: boolean } {
    if (!this.built || this.isWalkable(x, z, radius)) {
      return { x, z, recovered: false };
    }
    const [nx, nz] = this.findNearestWalkable(x, z, radius);
    return { x: nx, z: nz, recovered: true };
  }

  /**
   * 8-directional A* pathfinding on the 0.5u walkability grid with line-of-sight smoothing.
   * Automatically projects unwalkable goals (e.g. tapping middle of lake) to the nearest shore cell!
   */
  findPath(startX: number, startZ: number, goalX: number, goalZ: number, radius = PLAYER_COLLISION_RADIUS): PathResult {
    if (!this.built) {
      return { path: [[goalX, goalZ]], goalX, goalZ, wasProjected: false, found: true };
    }

    const startSafe = this.recoverIfStuck(startX, startZ, radius);
    const wasProjected = !this.isWalkable(goalX, goalZ, radius);
    const [gxW, gzW] = wasProjected ? this.findNearestWalkable(goalX, goalZ, radius) : [goalX, goalZ];

    // Direct line-of-sight fast path
    if (this.hasLineOfSight(startSafe.x, startSafe.z, gxW, gzW, radius)) {
      return { path: [[gxW, gzW]], goalX: gxW, goalZ: gzW, wasProjected, found: true };
    }

    const sCell = this.worldToGrid(startSafe.x, startSafe.z);
    const eCell = this.worldToGrid(gxW, gzW);
    const dim = this.dim;
    const total = dim * dim;

    const gScore = new Float32Array(total);
    gScore.fill(Infinity);
    const cameFrom = new Int32Array(total);
    cameFrom.fill(-1);
    const closed = new Uint8Array(total);

    const startIdx = this.idx(sCell.gx, sCell.gz);
    const endIdx = this.idx(eCell.gx, eCell.gz);
    gScore[startIdx] = 0;

    // Lightweight binary min-heap of [nodeIdx, fScore]
    const heapIdx: number[] = [startIdx];
    const heapF: number[] = [Math.hypot(eCell.gx - sCell.gx, eCell.gz - sCell.gz)];

    const pushHeap = (n: number, f: number) => {
      let i = heapIdx.length;
      heapIdx.push(n);
      heapF.push(f);
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heapF[p] <= f) break;
        heapIdx[i] = heapIdx[p];
        heapF[i] = heapF[p];
        i = p;
      }
      heapIdx[i] = n;
      heapF[i] = f;
    };

    const popHeap = (): number => {
      const top = heapIdx[0];
      const lastIdx = heapIdx.pop()!;
      const lastF = heapF.pop()!;
      if (heapIdx.length > 0) {
        heapIdx[0] = lastIdx;
        heapF[0] = lastF;
        let i = 0;
        const len = heapIdx.length;
        while (true) {
          let smallest = i;
          const l = (i << 1) + 1;
          const r = l + 1;
          if (l < len && heapF[l] < heapF[smallest]) smallest = l;
          if (r < len && heapF[r] < heapF[smallest]) smallest = r;
          if (smallest === i) break;
          const tmpIdx = heapIdx[i];
          const tmpF = heapF[i];
          heapIdx[i] = heapIdx[smallest];
          heapF[i] = heapF[smallest];
          heapIdx[smallest] = tmpIdx;
          heapF[smallest] = tmpF;
          i = smallest;
        }
      }
      return top;
    };

    const dirs: Array<[number, number, number]> = [
      [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
      [1, 1, 1.4142], [-1, 1, 1.4142], [1, -1, 1.4142], [-1, -1, 1.4142]
    ];

    let iterations = 0;
    let found = false;

    while (heapIdx.length > 0 && iterations < 28000) {
      iterations++;
      const cur = popHeap();
      if (cur === endIdx) {
        found = true;
        break;
      }
      if (closed[cur]) continue;
      closed[cur] = 1;

      const cx = cur % dim;
      const cz = (cur / dim) | 0;
      const curG = gScore[cur];

      for (let d = 0; d < 8; d++) {
        const [ox, oz, stepCost] = dirs[d];
        const nx = cx + ox;
        const nz = cz + oz;
        if (nx < 0 || nx >= dim || nz < 0 || nz >= dim) continue;
        const nIdx = nz * dim + nx;
        if (closed[nIdx] || this.activeGrid[nIdx] !== CELL_WALKABLE) continue;
        // Prevent diagonal corner cutting through solid/water corners
        if (ox !== 0 && oz !== 0) {
          if (this.activeGrid[cz * dim + nx] !== CELL_WALKABLE || this.activeGrid[nz * dim + cx] !== CELL_WALKABLE) {
            continue;
          }
        }
        const tentG = curG + stepCost;
        if (tentG < gScore[nIdx]) {
          gScore[nIdx] = tentG;
          cameFrom[nIdx] = cur;
          const h = Math.hypot(eCell.gx - nx, eCell.gz - nz);
          pushHeap(nIdx, tentG + h);
        }
      }
    }

    if (!found) {
      return { path: [], goalX: gxW, goalZ: gzW, wasProjected, found: false };
    }

    // Reconstruct cell path
    const rawPts: Array<[number, number]> = [];
    let cur = endIdx;
    while (cur !== -1 && cur !== startIdx) {
      rawPts.push(this.gridToWorld(cur % dim, (cur / dim) | 0));
      cur = cameFrom[cur];
    }
    rawPts.reverse();
    if (rawPts.length > 0) {
      rawPts[rawPts.length - 1] = [gxW, gzW];
    }

    // Line-of-sight string-pull smoothing (removes stair-stepping)
    const smoothed = this.smoothPath([startSafe.x, startSafe.z], rawPts, radius);
    return { path: smoothed, goalX: gxW, goalZ: gzW, wasProjected, found: true };
  }

  hasLineOfSight(x0: number, z0: number, x1: number, z1: number, radius = PLAYER_COLLISION_RADIUS): boolean {
    const dist = Math.hypot(x1 - x0, z1 - z0);
    const steps = Math.max(2, Math.ceil(dist / 0.35));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const sx = x0 + (x1 - x0) * t;
      const sz = z0 + (z1 - z0) * t;
      if (!this.isWalkable(sx, sz, radius)) return false;
    }
    return true;
  }

  private smoothPath(
    start: [number, number],
    pts: Array<[number, number]>,
    radius: number
  ): Array<[number, number]> {
    if (pts.length <= 1) return pts;
    const out: Array<[number, number]> = [];
    let anchor = start;
    let i = 0;
    while (i < pts.length) {
      let furthest = i;
      for (let j = pts.length - 1; j > i; j--) {
        if (this.hasLineOfSight(anchor[0], anchor[1], pts[j][0], pts[j][1], radius)) {
          furthest = j;
          break;
        }
      }
      out.push(pts[furthest]);
      anchor = pts[furthest];
      i = furthest + 1;
    }
    return out;
  }

  /**
   * Item 3: Returns ONLY the single closest overlapping trigger zone so HUD buttons never stack!
   */
  getClosestTrigger(px: number, pz: number): WorldTriggerZone | null {
    let best: WorldTriggerZone | null = null;
    let bestDist = Infinity;
    for (const tz of this.triggerZones) {
      let inside = false;
      let d = Math.hypot(px - tz.x, pz - tz.z);
      if (tz.id === 'trigger_fish_lake') {
        // Cover the entire Crystal Lake shoreline (center 12.8, 4.5, r=6.6 + 3.0u shore band)
        const distToLakeCenter = Math.hypot(px - 12.8, pz - 4.5);
        const distToShore = Math.abs(distToLakeCenter - 6.6);
        inside = d <= tz.radius || distToLakeCenter <= 9.6;
        d = Math.min(d, distToShore);
      } else if (tz.shape === 'circle') {
        inside = d <= tz.radius;
      } else {
        inside = Math.abs(px - tz.x) <= (tz.halfW ?? tz.radius) && Math.abs(pz - tz.z) <= (tz.halfD ?? tz.radius);
      }
      if (inside && d < bestDist) {
        bestDist = d;
        best = tz;
      }
    }
    return best;
  }

  /** Diagnostic counts for Item 5 automated verification */
  getFootprintSummary(): { solidCircles: number; solidRects: number; walkableCells: number; blockedCells: number } {
    let w = 0;
    let b = 0;
    for (let i = 0; i < this.activeGrid.length; i++) {
      if (this.activeGrid[i] === CELL_WALKABLE) w++;
      else b++;
    }
    return {
      solidCircles: this.solidCircles.length,
      solidRects: this.solidRects.length,
      walkableCells: w,
      blockedCells: b
    };
  }
}
