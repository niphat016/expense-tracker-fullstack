import * as THREE from 'three';
import { CharacterAnimController } from './glb-loader.service';

export interface ExclusionCircle {
  x: number;
  z: number;
  r: number;
}

export interface RoamBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export type LivingAgentMode =
  | 'ground'
  | 'procedural'
  | 'crab'
  | 'butterfly'
  | 'fish'
  | 'dolphin';

export interface LivingAgentConfig {
  group: THREE.Group;
  model?: THREE.Object3D;
  mode: LivingAgentMode;
  anim?: CharacterAnimController;
  homeX: number;
  homeZ: number;
  roamRadius: number;
  bounds?: RoamBounds;
  maxSpeed: number;
  refWalkSpeed: number;
  accel?: number;
  decel?: number;
  turnRate?: number;
  phase: number;
  /** For butterfly: elliptical radii and altitude above ground */
  ellipseRx?: number;
  ellipseRz?: number;
  flyAltMin?: number;
  flyAltMax?: number;
  /** For fish/dolphin: swim orbit radius from island center & depth below ocean surface */
  orbitRadius?: number;
  swimDepth?: number;
  /** Optional splash / ripple callback for fish & dolphins */
  onRipple?: (x: number, z: number, strong: boolean) => void;
}

function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  const diff = wrapAngle(target - current);
  return wrapAngle(current + diff * (1 - Math.exp(-lambda * dt)));
}

/**
 * Shared living-entity movement controller for Spendly World.
 * Handles smooth steering acceleration/deceleration, damped turning (0.3-0.5s),
 * speed-synced animation timeScale, terrain height & slope following,
 * randomized idle pauses (2-8s) with alternating idle clips, exclusion-zone avoidance,
 * procedural bouncy waddle for unanimated animals (pig/duck), butterfly flower landings,
 * sideways crab scuttles, underwater fish banking, and parabolic dolphin jumps.
 */
export class LivingMovementSystem {
  private readonly agents: Array<
    LivingAgentConfig & {
      x: number;
      y: number;
      z: number;
      vx: number;
      vz: number;
      speed: number;
      heading: number;
      targetX: number;
      targetZ: number;
      state: 'move' | 'idle' | 'sit' | 'jump';
      stateTimer: number;
      idleAltActive: boolean;
      seed: number;
      stepPhase: number;
      rippleCooldown: number;
      // Dolphin parabolic jump state
      jumpCooldown: number;
      jumpElapsed: number;
      jumpDuration: number;
      jumpEntryDone: boolean;
      orbitAngle: number;
      orbitDir: number;
    }
  > = [];

  private readonly exclusions: ExclusionCircle[] = [];
  private getTerrainHeight: (x: number, z: number) => number = () => 0.35;
  private gridWalkableCheck: ((x: number, z: number) => boolean) | null = null;
  private oceanY = -0.55;

  setEnvironment(
    getTerrainHeight: (x: number, z: number) => number,
    exclusions: ExclusionCircle[],
    oceanY = -0.55,
    gridWalkableCheck?: (x: number, z: number) => boolean
  ): void {
    this.getTerrainHeight = getTerrainHeight;
    this.exclusions.length = 0;
    this.exclusions.push(...exclusions);
    this.oceanY = oceanY;
    this.gridWalkableCheck = gridWalkableCheck ?? null;
    // Snap any already-registered ground agents that spawned in a blocked cell onto walkable ground
    if (this.gridWalkableCheck) {
      for (let i = 0; i < this.agents.length; i++) {
        const a = this.agents[i];
        if (a.mode === 'fish' || a.mode === 'dolphin' || a.mode === 'butterfly') continue;
        if (!this.gridWalkableCheck(a.x, a.z)) {
          const snapped = this.findNearestWalkablePos(a.x, a.z);
          if (snapped) {
            a.x = snapped[0];
            a.z = snapped[1];
            a.homeX = snapped[0];
            a.homeZ = snapped[1];
            a.y = this.getTerrainHeight(a.x, a.z);
            a.group.position.set(a.x, a.y, a.z);
            this.pickNewWaypoint(a);
          }
        }
      }
    }
  }

  private findNearestWalkablePos(x: number, z: number): [number, number] | null {
    if (!this.gridWalkableCheck) return [x, z];
    if (this.gridWalkableCheck(x, z)) return [x, z];
    for (let r = 0.5; r <= 12.0; r += 0.5) {
      for (let k = 0; k < 16; k++) {
        const ang = (k / 16) * Math.PI * 2;
        const cx = x + Math.cos(ang) * r;
        const cz = z + Math.sin(ang) * r;
        if (this.gridWalkableCheck(cx, cz)) return [cx, cz];
      }
    }
    return null;
  }

  getGroundAgentPositions(): Array<{ x: number; y: number; z: number }> {
    const out: Array<{ x: number; y: number; z: number }> = [];
    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      if (a.mode === 'ground' || a.mode === 'procedural' || a.mode === 'crab') {
        out.push({ x: a.x, y: a.y, z: a.z });
      }
    }
    return out;
  }

  addAgent(cfg: LivingAgentConfig): void {
    const seed = Math.abs(Math.sin(cfg.phase * 12.9898 + cfg.homeX * 78.233) * 43758.5453) % 1000;
    const initY =
      cfg.mode === 'fish' || cfg.mode === 'dolphin'
        ? this.oceanY - (cfg.swimDepth ?? 0.35)
        : cfg.mode === 'butterfly'
          ? (cfg.flyAltMin ?? 1.6)
          : this.getTerrainHeight(cfg.homeX, cfg.homeZ);

    const isWater = cfg.mode === 'fish' || cfg.mode === 'dolphin';
    const orbitAngle = cfg.phase;
    let initX = isWater ? Math.cos(orbitAngle) * (cfg.orbitRadius ?? 60) : cfg.homeX;
    let initZ = isWater ? Math.sin(orbitAngle) * (cfg.orbitRadius ?? 60) : cfg.homeZ;
    // If a ground agent spawns in a blocked cell, snap cleanly onto nearest walkable ground
    let safeHomeX = cfg.homeX;
    let safeHomeZ = cfg.homeZ;
    if (!isWater && cfg.mode !== 'butterfly' && this.gridWalkableCheck && !this.gridWalkableCheck(initX, initZ)) {
      const snapped = this.findNearestWalkablePos(initX, initZ);
      if (snapped) {
        initX = snapped[0];
        initZ = snapped[1];
        safeHomeX = snapped[0];
        safeHomeZ = snapped[1];
      }
    }
    const initHeading = isWater ? -orbitAngle : (seed % (Math.PI * 2));

    cfg.group.position.set(initX, initY, initZ);
    cfg.group.rotation.y = initHeading;

    const agent = {
      ...cfg,
      homeX: safeHomeX,
      homeZ: safeHomeZ,
      x: initX,
      y: initY,
      z: initZ,
      vx: 0,
      vz: 0,
      speed: 0,
      heading: initHeading,
      targetX: initX,
      targetZ: initZ,
      state: (isWater || cfg.mode === 'butterfly' ? 'move' : seed % 10 > 3.5 ? 'move' : 'idle') as
        | 'move'
        | 'idle'
        | 'sit'
        | 'jump',
      stateTimer: 2.2 + (seed % 4.5),
      idleAltActive: false,
      seed,
      stepPhase: cfg.phase * 3.1,
      rippleCooldown: 0.8 + (seed % 2.2),
      jumpCooldown: 20 + (seed % 20), // 20-40s between dolphin parabolic arcs
      jumpElapsed: 0,
      jumpDuration: 2.3,
      jumpEntryDone: false,
      orbitAngle,
      orbitDir: cfg.phase % 2 > 1 ? 1 : -1
    };

    if (!isWater && cfg.mode !== 'butterfly') {
      this.pickNewWaypoint(agent);
    }
    this.agents.push(agent);
  }

  clear(): void {
    this.agents.length = 0;
  }

  private rand(agent: { seed: number }): number {
    agent.seed = (agent.seed * 1664525 + 1013904223) % 4294967296;
    return agent.seed / 4294967296;
  }

  private isBlocked(x: number, z: number, bounds?: RoamBounds): boolean {
    if (bounds) {
      if (x < bounds.minX || x > bounds.maxX || z < bounds.minZ || z > bounds.maxZ) return true;
    }
    // Use shared WorldCollisionService walkability grid when available (single source of truth!)
    if (this.gridWalkableCheck) {
      return !this.gridWalkableCheck(x, z);
    }
    // Fallback if grid not yet built
    if (Math.hypot(x, z) > 45.5) return true;
    for (let i = 0; i < this.exclusions.length; i++) {
      const ex = this.exclusions[i];
      const dx = x - ex.x;
      const dz = z - ex.z;
      if (dx * dx + dz * dz < ex.r * ex.r) return true;
    }
    return false;
  }

  private pickNewWaypoint(agent: (typeof this.agents)[number]): void {
    for (let attempt = 0; attempt < 12; attempt++) {
      const ang = this.rand(agent) * Math.PI * 2;
      const dist = (0.35 + this.rand(agent) * 0.65) * agent.roamRadius;
      let tx = agent.homeX + Math.cos(ang) * dist;
      let tz = agent.homeZ + Math.sin(ang) * dist;
      if (agent.bounds) {
        tx = Math.max(agent.bounds.minX, Math.min(agent.bounds.maxX, tx));
        tz = Math.max(agent.bounds.minZ, Math.min(agent.bounds.maxZ, tz));
      }
      if (!this.isBlocked(tx, tz, agent.bounds)) {
        agent.targetX = tx;
        agent.targetZ = tz;
        return;
      }
    }
    agent.targetX = agent.homeX;
    agent.targetZ = agent.homeZ;
  }

  update(dt: number, elapsedSec: number): void {
    const safeDt = Math.min(dt, 0.12);
    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      if (a.mode === 'butterfly') {
        this.updateButterfly(a, safeDt, elapsedSec);
      } else if (a.mode === 'fish') {
        this.updateFish(a, safeDt, elapsedSec);
      } else if (a.mode === 'dolphin') {
        this.updateDolphin(a, safeDt, elapsedSec);
      } else {
        this.updateGround(a, safeDt, elapsedSec);
      }
    }
  }

  private updateGround(a: (typeof this.agents)[number], dt: number, sec: number): void {
    a.stateTimer -= dt;
    const accel = a.accel ?? 1.8;
    const decel = a.decel ?? 2.4;
    const turnRate = a.turnRate ?? 6.5; // ~0.35s smooth damped turn

    if (a.state === 'idle') {
      // Decelerate smoothly to stop
      a.speed = Math.max(0, a.speed - decel * dt);
      if (a.anim) {
        if (a.speed > 0.06) {
          a.anim.play('walk', Math.max(0.45, a.speed / Math.max(0.1, a.refWalkSpeed)));
        } else {
          a.anim.play(a.idleAltActive && a.anim.has('idleAlt') ? 'idleAlt' : 'idle', 0.92);
        }
      }
      if (a.stateTimer <= 0) {
        if (!a.idleAltActive && this.rand(a) < 0.45) {
          // Switch to secondary idle (grazing/pecking/looking) for 2-4s
          a.idleAltActive = true;
          a.stateTimer = 2.0 + this.rand(a) * 2.5;
        } else {
          a.idleAltActive = false;
          a.state = 'move';
          a.stateTimer = a.mode === 'crab' ? 1.4 + this.rand(a) * 1.4 : 4.0 + this.rand(a) * 5.0;
          this.pickNewWaypoint(a);
        }
      }
    } else {
      const dx = a.targetX - a.x;
      const dz = a.targetZ - a.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 0.35 || a.stateTimer <= 0) {
        a.state = 'idle';
        a.idleAltActive = this.rand(a) < 0.35;
        a.stateTimer = 2.0 + this.rand(a) * 6.0; // Random 2-8s pause
      } else {
        // Compute steering direction with soft repulsion from exclusions
        let dirX = dx / dist;
        let dirZ = dz / dist;

        for (let j = 0; j < this.exclusions.length; j++) {
          const ex = this.exclusions[j];
          const rx = a.x - ex.x;
          const rz = a.z - ex.z;
          const rd = Math.hypot(rx, rz);
          const margin = ex.r + 0.9;
          if (rd > 0.01 && rd < margin) {
            const push = ((margin - rd) / margin) * 1.8;
            dirX += (rx / rd) * push;
            dirZ += (rz / rd) * push;
          }
        }
        const dLen = Math.hypot(dirX, dirZ) || 1;
        dirX /= dLen;
        dirZ /= dLen;

        const desiredHeading = Math.atan2(dirX, dirZ);
        // Smooth damped turning (curves around smoothly, never 180-deg snap)
        a.heading = dampAngle(a.heading, desiredHeading, turnRate, dt);

        // Slow down when turning sharply or approaching waypoint
        const turnAlign = Math.max(0.25, Math.cos(wrapAngle(desiredHeading - a.heading)));
        const arrivalFactor = Math.min(1, dist / 1.4);
        const desiredSpeed = a.maxSpeed * turnAlign * arrivalFactor;
        if (a.speed < desiredSpeed) {
          a.speed = Math.min(desiredSpeed, a.speed + accel * dt);
        } else {
          a.speed = Math.max(desiredSpeed, a.speed - decel * dt);
        }

        const nx = a.x + Math.sin(a.heading) * a.speed * dt;
        const nz = a.z + Math.cos(a.heading) * a.speed * dt;
        const nextCollisionBlocked = this.gridWalkableCheck ? !this.gridWalkableCheck(nx, nz) : false;
        const nextBlocked = this.isBlocked(nx, nz, a.bounds);
        const curBlocked = this.isBlocked(a.x, a.z, a.bounds);
        if (!nextCollisionBlocked && (!nextBlocked || curBlocked)) {
          a.x = nx;
          a.z = nz;
        } else {
          // Pick a fresh clear waypoint instead of getting stuck
          this.pickNewWaypoint(a);
          a.speed *= 0.4;
        }

        if (a.anim) {
          const scale = Math.max(0.45, Math.min(1.65, a.speed / Math.max(0.1, a.refWalkSpeed)));
          a.anim.play('walk', scale);
        }
      }
    }

    // Terrain height & gentle slope alignment
    const h = this.getTerrainHeight(a.x, a.z);
    const eps = 0.35;
    const hF = this.getTerrainHeight(a.x + Math.sin(a.heading) * eps, a.z + Math.cos(a.heading) * eps);
    const hR = this.getTerrainHeight(a.x + Math.cos(a.heading) * eps, a.z - Math.sin(a.heading) * eps);
    const slopePitch = Math.max(-0.22, Math.min(0.22, -(hF - h) / eps * 0.45));
    const slopeRoll = Math.max(-0.18, Math.min(0.18, (hR - h) / eps * 0.45));

    // Visual facing: crab scuttles sideways (+PI/2 offset), others face movement direction
    const visualYaw = a.mode === 'crab' ? a.heading + Math.PI / 2 : a.heading;
    a.group.rotation.y = visualYaw;

    if (a.mode === 'procedural') {
      // Pig & Duck have 0 GLB clips: breathing + gentle sway when idle, bouncy waddle when walking
      const moving = a.speed > 0.05;
      a.stepPhase += dt * (moving ? 9.5 * (a.speed / Math.max(0.1, a.maxSpeed)) : 2.1);
      const bounce = moving ? Math.abs(Math.sin(a.stepPhase)) * 0.075 : 0;
      const waddleRoll = moving ? Math.sin(a.stepPhase) * 0.14 : Math.sin(sec * 1.4 + a.phase) * 0.03;
      const breathe = 1 + Math.sin(sec * 2.6 + a.phase) * 0.025;
      a.group.position.set(a.x, h + bounce, a.z);
      a.group.rotation.x = slopePitch + (moving ? Math.cos(a.stepPhase * 2) * 0.04 : 0);
      a.group.rotation.z = slopeRoll + waddleRoll;
      if (a.model) {
        a.model.scale.y = (a.model.userData['baseScaleY'] ?? a.model.scale.y) * breathe;
        if (!a.model.userData['baseScaleY']) a.model.userData['baseScaleY'] = a.model.scale.y / breathe;
      }
    } else {
      a.group.position.set(a.x, h, a.z);
      a.group.rotation.x = slopePitch;
      a.group.rotation.z = slopeRoll;
    }
  }

  private updateButterfly(a: (typeof this.agents)[number], dt: number, sec: number): void {
    a.stateTimer -= dt;
    const rx = a.ellipseRx ?? a.roamRadius * 1.35;
    const rz = a.ellipseRz ?? a.roamRadius * 0.78;
    const altMin = a.flyAltMin ?? 1.5;
    const altMax = a.flyAltMax ?? 2.3;

    if (a.state === 'sit') {
      // Resting gently on flower/bush using Sitting1 / Sitting2
      const groundY = this.getTerrainHeight(a.x, a.z) + 0.42;
      a.y += (groundY - a.y) * Math.min(1, dt * 3.5);
      a.group.position.set(a.x, a.y, a.z);
      if (a.anim) {
        a.anim.play(a.idleAltActive && a.anim.has('sitAlt') ? 'sitAlt' : 'sit', 0.9);
      }
      if (a.stateTimer <= 0) {
        a.state = 'move';
        a.stateTimer = 5.5 + this.rand(a) * 6.5;
      }
      return;
    }

    // Wide non-circular ellipse with organic harmonic wobble
    a.stepPhase += dt * a.maxSpeed;
    const t = a.stepPhase + a.phase;
    const tx = a.homeX + Math.cos(t) * rx + Math.sin(t * 2.3) * 0.65;
    const tz = a.homeZ + Math.sin(t) * rz + Math.cos(t * 1.7) * 0.55;
    const dx = tx - a.x;
    const dz = tz - a.z;
    a.x += dx * Math.min(1, dt * 2.2);
    a.z += dz * Math.min(1, dt * 2.2);

    const targetAlt = altMin + (altMax - altMin) * (0.5 + 0.5 * Math.sin(sec * 0.9 + a.phase));
    a.y += (targetAlt - a.y) * Math.min(1, dt * 2.5);
    a.group.position.set(a.x, a.y, a.z);

    if (Math.hypot(dx, dz) > 0.005) {
      a.heading = dampAngle(a.heading, Math.atan2(dx, dz), 6.0, dt);
    }
    a.group.rotation.y = a.heading;
    a.group.rotation.z = Math.sin(t * 2.1) * 0.14;
    if (a.anim) a.anim.play('idle', 1.45); // 'idle' maps to Flying for butterfly

    if (a.stateTimer <= 0) {
      a.state = 'sit';
      a.idleAltActive = this.rand(a) < 0.5;
      a.stateTimer = 2.2 + this.rand(a) * 3.2;
    }
  }

  private updateFish(a: (typeof this.agents)[number], dt: number, sec: number): void {
    const baseR = a.orbitRadius ?? 60;
    const angularSpeed = (a.maxSpeed / baseR) * a.orbitDir;
    a.orbitAngle += angularSpeed * dt;

    // Gentle sinusoidal meander in deep water (always strictly >= 55u from island center)
    const rWobble = Math.sin(sec * 0.45 + a.phase * 2.1) * 2.4;
    const r = Math.max(55.5, baseR + rWobble);
    const nx = Math.cos(a.orbitAngle) * r;
    const nz = Math.sin(a.orbitAngle) * r;
    const dx = nx - a.x;
    const dz = nz - a.z;

    const targetHeading = Math.atan2(dx, dz);
    const turnDelta = wrapAngle(targetHeading - a.heading);
    a.heading = dampAngle(a.heading, targetHeading, 5.5, dt);

    a.x = nx;
    a.z = nz;
    // Strictly underwater: 0.2 to 0.6 units below oceanSurfaceY (-0.55)
    const depth = (a.swimDepth ?? 0.35) + Math.sin(sec * 0.8 + a.phase) * 0.08;
    const clampedDepth = Math.max(0.22, Math.min(0.65, depth));
    a.y = this.oceanY - clampedDepth;

    a.group.position.set(a.x, a.y, a.z);
    a.group.rotation.y = a.heading;
    // Subtle banking roll into turns
    a.group.rotation.z = Math.max(-0.22, Math.min(0.22, -turnDelta * 2.2));
    a.group.rotation.x = Math.cos(sec * 0.8 + a.phase) * 0.05;

    if (a.anim) a.anim.play('idle', 1.0);

    // Faint surface ripples when swimming near the top (< 0.34 below surface)
    a.rippleCooldown -= dt;
    if (clampedDepth < 0.34 && a.rippleCooldown <= 0) {
      a.rippleCooldown = 2.2 + this.rand(a) * 2.4;
      a.onRipple?.(a.x, a.z, false);
    }
  }

  private updateDolphin(a: (typeof this.agents)[number], dt: number, sec: number): void {
    const baseR = a.orbitRadius ?? 64;
    const isJumping = a.state === 'jump';
    const speedMult = isJumping ? 1.45 : 1.0;
    const angularSpeed = ((a.maxSpeed * speedMult) / baseR) * a.orbitDir;
    a.orbitAngle += angularSpeed * dt;

    const r = Math.max(58, baseR + Math.sin(sec * 0.32 + a.phase) * 2.2);
    const nx = Math.cos(a.orbitAngle) * r;
    const nz = Math.sin(a.orbitAngle) * r;
    const dx = nx - a.x;
    const dz = nz - a.z;
    const targetHeading = Math.atan2(dx, dz);
    const turnDelta = wrapAngle(targetHeading - a.heading);
    a.heading = dampAngle(a.heading, targetHeading, 5.0, dt);
    a.x = nx;
    a.z = nz;

    let pitch = 0;
    if (isJumping) {
      a.jumpElapsed += dt;
      const u = Math.min(1, a.jumpElapsed / a.jumpDuration);
      // Smooth parabolic arc: starts underwater (-0.45), peaks at +1.55 above ocean surface, dives back to -0.45
      const arc = 4 * u * (1 - u); // 0 -> 1 -> 0
      a.y = this.oceanY - 0.45 + arc * 2.0;
      // Derivative of parabola gives nose pitch (nose up on ascent, nose down on dive)
      pitch = -(1 - 2 * u) * 0.65;
      if (u >= 0.92 && !a.jumpEntryDone) {
        a.jumpEntryDone = true;
        a.onRipple?.(a.x, a.z, true); // Splash & ripple ring on re-entry!
      }
      if (u >= 1) {
        a.state = 'move';
        a.jumpCooldown = 20 + this.rand(a) * 20; // Next jump in 20-40s
      }
    } else {
      // Mostly underwater (-0.32 to -0.58 below ocean surface)
      const subDepth = 0.44 + Math.sin(sec * 0.9 + a.phase) * 0.1;
      a.y = this.oceanY - subDepth;
      pitch = Math.cos(sec * 0.9 + a.phase) * 0.08;

      a.jumpCooldown -= dt;
      if (a.jumpCooldown <= 0) {
        a.state = 'jump';
        a.jumpElapsed = 0;
        a.jumpDuration = 2.2;
        a.jumpEntryDone = false;
        a.onRipple?.(a.x, a.z, true); // Splash & ripple ring on exit!
      }
    }

    a.group.position.set(a.x, a.y, a.z);
    a.group.rotation.y = a.heading;
    a.group.rotation.x = pitch;
    a.group.rotation.z = Math.max(-0.2, Math.min(0.2, -turnDelta * 1.8));
    if (a.anim) a.anim.play('idle', isJumping ? 1.45 : 0.95);
  }
}
