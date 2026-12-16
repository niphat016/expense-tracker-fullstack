import { Injectable, inject, isDevMode, signal } from '@angular/core';
import * as THREE from 'three';
import {
  CELL_WALKABLE,
  COLLISION_GRID_DIM,
  COLLISION_MAX,
  COLLISION_MIN,
  PLAYER_COLLISION_RADIUS,
  WorldCollisionService
} from './world-collision.service';

@Injectable({ providedIn: 'root' })
export class WorldCollisionDebugService {
  private readonly collision = inject(WorldCollisionService);

  readonly isDev =
    isDevMode() ||
    (typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1' ||
        window.location.search.includes('dev=1') ||
        window.location.search.includes('debug=colliders')));

  readonly enabled = signal<boolean>(
    typeof window !== 'undefined' && window.location.search.includes('debug=colliders')
  );
  readonly showWalkable = signal<boolean>(true);
  readonly showTriggers = signal<boolean>(true);
  readonly showAgents = signal<boolean>(true);

  private scene: THREE.Scene | null = null;
  private root: THREE.Group | null = null;
  private walkableMesh: THREE.Mesh | null = null;
  private walkableTex: THREE.CanvasTexture | null = null;
  private triggerGroup: THREE.Group | null = null;
  private agentsGroup: THREE.Group | null = null;
  private pathLine: THREE.Line | null = null;
  private playerCapsule: THREE.Mesh | null = null;
  private npcCapsules: THREE.Mesh[] = [];
  private lastGridVersion = -1;

  attach(scene: THREE.Scene): void {
    this.dispose();
    this.scene = scene;
    if (this.isDev && this.enabled()) {
      this.ensureBuilt();
    }
  }

  toggleEnabled(): void {
    if (!this.isDev) return;
    const next = !this.enabled();
    this.enabled.set(next);
    if (next) {
      this.ensureBuilt();
      if (this.root) this.root.visible = true;
    } else if (this.root) {
      this.root.visible = false;
    }
  }

  toggleLayer(layer: 'walkable' | 'triggers' | 'agents'): void {
    if (!this.isDev) return;
    if (layer === 'walkable') this.showWalkable.set(!this.showWalkable());
    else if (layer === 'triggers') this.showTriggers.set(!this.showTriggers());
    else this.showAgents.set(!this.showAgents());
    this.syncLayerVisibility();
  }

  private syncLayerVisibility(): void {
    if (this.walkableMesh) this.walkableMesh.visible = this.showWalkable();
    if (this.triggerGroup) this.triggerGroup.visible = this.showTriggers();
    if (this.agentsGroup) this.agentsGroup.visible = this.showAgents();
  }

  private ensureBuilt(): void {
    if (this.root || !this.scene) return;
    const root = new THREE.Group();
    root.name = 'collisionDebugRoot';
    this.scene.add(root);
    this.root = root;

    // 1. Walkability Grid Plane (1 draw call: green walkable / red blocked)
    const size = COLLISION_MAX - COLLISION_MIN;
    const geo = new THREE.PlaneGeometry(size, size);
    geo.rotateX(-Math.PI / 2);
    const canvas = document.createElement('canvas');
    canvas.width = COLLISION_GRID_DIM;
    canvas.height = COLLISION_GRID_DIM;
    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72
    });
    const gridMesh = new THREE.Mesh(geo, mat);
    gridMesh.name = 'debugWalkabilityGrid';
    gridMesh.position.set(0, 0.44, 0);
    gridMesh.renderOrder = 2;
    root.add(gridMesh);
    this.walkableMesh = gridMesh;
    this.walkableTex = tex;

    // 2. Blue Trigger Circles + Floating Labels
    const trigGroup = new THREE.Group();
    trigGroup.name = 'debugTriggersGroup';
    const trigMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const trigRingMat = new THREE.MeshBasicMaterial({
      color: 0x0ea5e9,
      side: THREE.DoubleSide,
      depthWrite: false
    });

    for (const tz of this.collision.triggerZones) {
      const y = Math.max(0.45, this.collision.getTerrainHeight(tz.x, tz.z) + 0.14);
      const fill = new THREE.Mesh(new THREE.CircleGeometry(tz.radius, 32), trigMat);
      fill.rotation.x = -Math.PI / 2;
      fill.position.set(tz.x, y, tz.z);
      const ring = new THREE.Mesh(new THREE.RingGeometry(tz.radius - 0.1, tz.radius, 36), trigRingMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(tz.x, y + 0.02, tz.z);
      trigGroup.add(fill, ring);

      // Label sprite showing id & radius
      const c = document.createElement('canvas');
      c.width = 360;
      c.height = 68;
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.fillStyle = 'rgba(2, 132, 199, 0.88)';
        ctx.beginPath();
        ctx.roundRect(4, 6, 352, 56, 16);
        ctx.fill();
        ctx.strokeStyle = '#BAE6FD';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 20px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${tz.id} (r=${tz.radius})`, 180, 34);
      }
      const lTex = new THREE.CanvasTexture(c);
      lTex.colorSpace = THREE.SRGBColorSpace;
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: lTex, transparent: true, depthTest: false }));
      spr.position.set(tz.x, y + 1.85, tz.z);
      spr.scale.set(4.6, 0.88, 1);
      trigGroup.add(spr);
    }
    root.add(trigGroup);
    this.triggerGroup = trigGroup;

    // 3. Yellow Agent Capsules + White A* Path Line
    const agGroup = new THREE.Group();
    agGroup.name = 'debugAgentsGroup';
    const capMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      wireframe: true,
      transparent: true,
      opacity: 0.9
    });
    const pCap = new THREE.Mesh(
      new THREE.CylinderGeometry(PLAYER_COLLISION_RADIUS, PLAYER_COLLISION_RADIUS, 1.1, 12),
      capMat
    );
    pCap.name = 'debugPlayerCapsule';
    agGroup.add(pCap);
    this.playerCapsule = pCap;

    const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const lineObj = new THREE.Line(
      lineGeo,
      new THREE.LineBasicMaterial({ color: 0xffffff, depthTest: false })
    );
    lineObj.name = 'debugAStarPath';
    lineObj.renderOrder = 5;
    lineObj.visible = false;
    agGroup.add(lineObj);
    this.pathLine = lineObj;

    root.add(agGroup);
    this.agentsGroup = agGroup;

    this.redrawWalkabilityTexture();
    this.syncLayerVisibility();
  }

  private redrawWalkabilityTexture(): void {
    if (!this.walkableTex || !this.collision.isBuilt()) return;
    const canvas = this.walkableTex.image as HTMLCanvasElement;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dim = COLLISION_GRID_DIM;
    const img = ctx.createImageData(dim, dim);
    const data = img.data;
    const grid = this.collision.getActiveGrid();

    for (let gz = 0; gz < dim; gz++) {
      for (let gx = 0; gx < dim; gx++) {
        const val = grid[gz * dim + gx];
        const pIdx = (gz * dim + gx) * 4;
        if (val === CELL_WALKABLE) {
          data[pIdx] = 34;
          data[pIdx + 1] = 197;
          data[pIdx + 2] = 94;
          data[pIdx + 3] = 88; // translucent green
        } else {
          data[pIdx] = 239;
          data[pIdx + 1] = 68;
          data[pIdx + 2] = 68;
          data[pIdx + 3] = 155; // translucent red
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    this.walkableTex.needsUpdate = true;
    this.lastGridVersion = this.collision.gridVersion();
  }

  /** Called from WorldIslandComponent.animate() — returns immediately with ZERO work when disabled! */
  update(playerPos: THREE.Vector3, agentPositions: Array<{ x: number; y: number; z: number }>): void {
    if (!this.isDev || !this.enabled()) return;
    this.ensureBuilt();
    if (!this.root) return;
    this.root.visible = true;

    if (this.lastGridVersion !== this.collision.gridVersion()) {
      this.redrawWalkabilityTexture();
    }

    if (this.showAgents()) {
      if (this.playerCapsule) {
        this.playerCapsule.position.set(playerPos.x, playerPos.y + 0.55, playerPos.z);
      }
      // Sync yellow capsules for NPCs / animals
      if (this.agentsGroup) {
        while (this.npcCapsules.length < agentPositions.length) {
          const cap = new THREE.Mesh(
            new THREE.CylinderGeometry(0.35, 0.35, 0.9, 10),
            new THREE.MeshBasicMaterial({ color: 0xfde047, wireframe: true })
          );
          this.agentsGroup.add(cap);
          this.npcCapsules.push(cap);
        }
        for (let i = 0; i < this.npcCapsules.length; i++) {
          const m = this.npcCapsules[i];
          if (i < agentPositions.length) {
            const ap = agentPositions[i];
            m.visible = true;
            m.position.set(ap.x, ap.y + 0.45, ap.z);
          } else {
            m.visible = false;
          }
        }
      }

      // Sync white A* path line
      if (this.pathLine) {
        const pts = this.collision.currentPath();
        if (pts.length > 0) {
          const vPts: THREE.Vector3[] = [new THREE.Vector3(playerPos.x, playerPos.y + 0.25, playerPos.z)];
          for (const [px, pz] of pts) {
            vPts.push(new THREE.Vector3(px, Math.max(0.45, this.collision.getTerrainHeight(px, pz) + 0.25), pz));
          }
          this.pathLine.geometry.dispose();
          this.pathLine.geometry = new THREE.BufferGeometry().setFromPoints(vPts);
          this.pathLine.visible = true;
        } else {
          this.pathLine.visible = false;
        }
      }
    }
  }

  dispose(): void {
    if (this.root && this.root.parent) {
      this.root.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Line || o instanceof THREE.Sprite) {
          (o as THREE.Mesh).geometry?.dispose?.();
          const m = (o as THREE.Mesh).material;
          if (Array.isArray(m)) m.forEach((x) => x.dispose());
          else m?.dispose?.();
        }
      });
      this.root.parent.remove(this.root);
    }
    this.walkableTex?.dispose();
    this.walkableTex = null;
    this.root = null;
    this.walkableMesh = null;
    this.triggerGroup = null;
    this.agentsGroup = null;
    this.pathLine = null;
    this.playerCapsule = null;
    this.npcCapsules = [];
    this.scene = null;
    this.lastGridVersion = -1;
  }
}
