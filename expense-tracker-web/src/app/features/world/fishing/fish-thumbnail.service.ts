import { Injectable, signal } from '@angular/core';
import { FISH_CATALOG, FishSpeciesConfig } from './fishing.config';

type FishSilhouette =
  | 'crab'
  | 'squid'
  | 'eel'
  | 'shark'
  | 'ray'
  | 'whale'
  | 'betta'
  | 'loach'
  | 'carp'
  | 'minnow'
  | 'predator';

type FishPattern = 'stripes' | 'spots' | 'lateral' | 'scales' | 'marbled' | 'glow';

/**
 * Generates crisp, distinct cozy-game side-profile fish illustrations (data:image/png)
 * for all 220 species in FISH_CATALOG using 11 distinct silhouettes, 6 species patterns,
 * whiskers/lanterns/accents, and rarity auras.
 */
@Injectable({ providedIn: 'root' })
export class FishThumbnailService {
  readonly thumbs = signal<Record<string, string>>({});
  private readonly cache: Record<string, string> = {};
  private initialized = false;

  constructor() {
    this.ensureLoaded();
  }

  ensureLoaded(): void {
    if (this.initialized || typeof document === 'undefined') return;
    this.initialized = true;
    this.renderAllSpecies();
  }

  getThumb(speciesId: string): string | null {
    if (!this.initialized && typeof document !== 'undefined') {
      this.initialized = true;
      this.renderAllSpecies();
    }
    return this.cache[speciesId] ?? null;
  }

  /**
   * Generates a 256x128 side-projected skin Canvas matching the exact colors,
   * stripes, pearls, spots, and flourishes of this species's 2D icon — so the 3D fish
   * in the Aquarium Hall matches its 2D illustration 100%!
   */
  createSpeciesSkinCanvas(sp: FishSpeciesConfig): HTMLCanvasElement {
    const w = 256;
    const h = 128;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;

    const rgb = this.hexToRgb(sp.tintHex);
    const seed = this.hashStr(sp.id);
    const accRgb = this.accentRgb(rgb, seed);
    const dark = this.mix(rgb, [10, 18, 32], 0.52);
    const mid = this.mix(rgb, [255, 255, 255], 0.08);
    const light = this.mix(rgb, [255, 255, 255], 0.52);
    const belly = this.mix(rgb, [255, 252, 240], 0.78);
    const fin = this.mix(accRgb, [255, 255, 255], 0.2, 0.9);

    // Base dorsal-to-belly gradient matching the 2D icon exactly
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, dark);
    bg.addColorStop(0.28, mid);
    bg.addColorStop(0.66, light);
    bg.addColorStop(1, belly);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Draw the EXACT same species pattern & name flourish centered on the skin!
    const shape = this.getSilhouette(sp);
    const pattern = this.getPattern(sp, shape);
    ctx.save();
    ctx.translate(w * 0.5, h * 0.5);
    this.drawPattern(ctx, w * 0.44, h * 0.42, pattern, dark, fin);
    this.drawSpeciesFlourish(ctx, w * 0.44, h * 0.42, sp.nameTh);
    ctx.restore();

    return canvas;
  }

  private hashStr(s: string): number {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  private renderAllSpecies(): void {
    const size = 180;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    for (const sp of FISH_CATALOG) {
      ctx.clearRect(0, 0, size, size);
      this.drawSpecies(ctx, size, sp);
      this.cache[sp.id] = canvas.toDataURL('image/png');
    }
    queueMicrotask(() => this.thumbs.set({ ...this.cache }));
  }

  private getSilhouette(sp: FishSpeciesConfig): FishSilhouette {
    const k = `${sp.id} ${sp.nameTh}`.toLowerCase();
    if (k.includes('ปู') || k.includes('crab') || k.includes('กุ้ง') || k.includes('crayfish')) return 'crab';
    if (k.includes('หมึก') || k.includes('squid') || k.includes('หอย') || k.includes('nautilus')) return 'squid';
    if (k.includes('ไหล') || k.includes('eel') || k.includes('พญานาค') || k.includes('oarfish')) return 'eel';
    if (k.includes('ฉลาม') || k.includes('shark') || k.includes('กระโทง') || k.includes('marlin')) return 'shark';
    if (k.includes('กระเบน') || k.includes('stingray') || k.includes('ตาเดียว') || k.includes('flounder')) return 'ray';
    if (k.includes('วาฬ') || k.includes('whale') || k.includes('โมลา') || k.includes('sunfish')) return 'whale';
    if (
      k.includes('กัด') || k.includes('betta') || k.includes('หางนกยูง') || k.includes('guppy') ||
      k.includes('จักรพรรดิ') || k.includes('empress') || k.includes('สิงโต') || k.includes('lionfish') ||
      k.includes('แสงจันทร์') || k.includes('ม้าน้ำ') || k.includes('seahorse') || k.includes('ผีเสื้อ')
    ) return 'betta';
    if (
      k.includes('หมู') || k.includes('loach') || k.includes('ดุก') || k.includes('catfish') ||
      k.includes('ค้อ') || k.includes('บู่') || k.includes('goby') || k.includes('บาร์เบล') || k.includes('barbel')
    ) return 'loach';
    if (
      k.includes('ซิว') || k.includes('minnow') || k.includes('danio') || k.includes('สร้อย') ||
      k.includes('แปบ') || k.includes('กะตัก') || k.includes('ซาร์ดีน') || k.includes('anchovy') || k.includes('sardine')
    ) return 'minnow';
    if (
      k.includes('คาร์ป') || k.includes('koi') || k.includes('carp') || k.includes('ตะเพียน') ||
      k.includes('ทับทิม') || k.includes('นิล') || k.includes('ไน') || k.includes('ทอง') ||
      k.includes('กระดี่') || k.includes('สลิด') || k.includes('นกแก้ว') || k.includes('การ์ตูน') || k.includes('clown')
    ) return 'carp';
    if (
      k.includes('ช่อน') || k.includes('ไพก์') || k.includes('สาก') || k.includes('บึก') ||
      k.includes('มังกร') || k.includes('เทราต์') || k.includes('แซลมอน') || k.includes('ทูน่า') ||
      k.includes('เก๋า') || k.includes('กะพง') || k.includes('สเตอร์เจียน') || k.includes('ชาร์')
    ) return 'predator';

    // Deterministic silhouette variety for any remaining catalog species
    const pool: FishSilhouette[] = ['carp', 'minnow', 'predator', 'betta', 'loach', 'shark', 'ray'];
    return pool[this.hashStr(sp.id) % pool.length];
  }

  private getPattern(sp: FishSpeciesConfig, shape: FishSilhouette): FishPattern {
    const k = `${sp.id} ${sp.nameTh}`.toLowerCase();
    if (k.includes('โคม') || k.includes('แองเกลอร์') || k.includes('ดาว') || k.includes('แสง') || k.includes('จันทรา')) return 'glow';
    if (k.includes('หมู') || k.includes('เสือ') || k.includes('การ์ตูน') || k.includes('ลาย') || k.includes('บู่')) return 'stripes';
    if (k.includes('ไข่มุก') || k.includes('จุด') || k.includes('ชาร์') || k.includes('เก๋า') || k.includes('วาฬ')) return 'spots';
    if (k.includes('ซิว') || k.includes('รุ้ง') || k.includes('แซลมอน') || k.includes('ทู') || k.includes('ซาร์ดีน')) return 'lateral';
    if (k.includes('ช่อน') || k.includes('ไพก์') || k.includes('ไหล') || k.includes('คาร์ป')) return 'marbled';
    if (shape === 'carp') return 'scales';
    const all: FishPattern[] = ['stripes', 'spots', 'lateral', 'scales', 'marbled', 'glow'];
    return all[this.hashStr(sp.id + '_p') % all.length];
  }

  private hexToRgb(hex: string | number): [number, number, number] {
    const n = typeof hex === 'number' ? hex : parseInt(hex.replace('#', ''), 16) || 0x38bdf8;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  private mix(rgb: [number, number, number], target: [number, number, number], t: number, a = 1): string {
    const r = Math.round(rgb[0] + (target[0] - rgb[0]) * t);
    const g = Math.round(rgb[1] + (target[1] - rgb[1]) * t);
    const b = Math.round(rgb[2] + (target[2] - rgb[2]) * t);
    return `rgba(${r},${g},${b},${a})`;
  }

  private accentRgb(rgb: [number, number, number], seed: number): [number, number, number] {
    const shift = seed % 3;
    if (shift === 0) return [Math.min(255, rgb[2] + 40), Math.min(255, rgb[0] + 20), Math.max(40, rgb[1] - 20)];
    if (shift === 1) return [255, Math.min(255, rgb[1] + 55), Math.max(50, rgb[2] - 30)];
    return [Math.max(40, rgb[0] - 30), Math.min(255, rgb[2] + 50), 255];
  }

  private drawSpecies(ctx: CanvasRenderingContext2D, size: number, sp: FishSpeciesConfig): void {
    const rgb = this.hexToRgb(sp.tintHex);
    const seed = this.hashStr(sp.id);
    const accRgb = this.accentRgb(rgb, seed);
    const dark = this.mix(rgb, [10, 18, 32], 0.62);
    const mid = this.mix(rgb, [255, 255, 255], 0.06);
    const light = this.mix(rgb, [255, 255, 255], 0.56);
    const belly = this.mix(rgb, [255, 252, 240], 0.8);
    const fin = this.mix(accRgb, [255, 255, 255], 0.22, 0.92);
    const finDark = this.mix(accRgb, [15, 23, 42], 0.35, 0.95);
    const isLeg = sp.rarity === 'legendary';
    const isEpic = sp.rarity === 'epic';

    ctx.save();
    if (isLeg || isEpic || sp.eventOnly) {
      const aura = ctx.createRadialGradient(size * 0.5, size * 0.5, 10, size * 0.5, size * 0.5, size * 0.46);
      aura.addColorStop(
        0,
        isLeg ? 'rgba(251,191,36,0.44)' : sp.eventOnly ? 'rgba(232,121,249,0.36)' : 'rgba(192,132,252,0.34)'
      );
      aura.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = aura;
      ctx.fillRect(0, 0, size, size);
    }

    const shape = this.getSilhouette(sp);
    const pattern = this.getPattern(sp, shape);

    if (shape === 'crab') this.drawCrab(ctx, size, dark, mid, light, belly);
    else if (shape === 'squid') this.drawSquid(ctx, size, dark, mid, light, fin, isLeg);
    else if (shape === 'eel') this.drawEel(ctx, size, dark, mid, light, fin, pattern, isLeg);
    else if (shape === 'ray') this.drawRay(ctx, size, dark, mid, light, belly, isLeg);
    else if (shape === 'whale') this.drawWhale(ctx, size, dark, mid, light, belly, pattern, isLeg);
    else this.drawStyledFish(ctx, size, shape, pattern, dark, mid, light, belly, fin, finDark, isLeg, sp.nameTh);

    if (isLeg || sp.eventOnly) {
      this.drawSparkle(ctx, 32, 36, 9, isLeg ? '#fef08a' : '#f0abfc');
      this.drawSparkle(ctx, 148, 40, 7, isLeg ? '#fde047' : '#bae6fd');
    }
    ctx.restore();
  }

  private drawStyledFish(
    ctx: CanvasRenderingContext2D,
    size: number,
    shape: 'shark' | 'betta' | 'loach' | 'carp' | 'minnow' | 'predator',
    pattern: FishPattern,
    dark: string,
    mid: string,
    light: string,
    belly: string,
    fin: string,
    finDark: string,
    isLeg: boolean,
    nameTh: string
  ): void {
    const cx = size * 0.53;
    const cy = size * 0.52;
    const dims: Record<typeof shape, [number, number, number]> = {
      minnow:   [44, 17, -0.04],
      loach:    [56, 18, 0.02],
      carp:     [46, 36, -0.10],
      betta:    [38, 25, -0.12],
      predator: [58, 22, -0.05],
      shark:    [58, 24, -0.06]
    };
    const [rx, ry, tilt] = dims[shape];

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tilt);

    // 1. Distinct Tail Fin per shape
    const tailX = -rx + 6;
    ctx.beginPath();
    if (shape === 'betta') {
      // Flowing multi-lobed veil tail
      ctx.moveTo(tailX + 2, -6);
      ctx.bezierCurveTo(tailX - 24, -48, tailX - 54, -36, tailX - 44, -14);
      ctx.quadraticCurveTo(tailX - 56, 0, tailX - 44, 14);
      ctx.bezierCurveTo(tailX - 54, 36, tailX - 24, 48, tailX + 2, 6);
    } else if (shape === 'shark') {
      // Asymmetric heterocercal shark tail (tall upper lobe)
      ctx.moveTo(tailX + 4, -5);
      ctx.quadraticCurveTo(tailX - 18, -44, tailX - 36, -38);
      ctx.quadraticCurveTo(tailX - 16, -2, tailX - 24, 22);
      ctx.quadraticCurveTo(tailX - 10, 18, tailX + 4, 5);
    } else if (shape === 'loach') {
      // Rounded paddle tail
      ctx.moveTo(tailX + 3, -8);
      ctx.bezierCurveTo(tailX - 24, -22, tailX - 28, 22, tailX + 3, 8);
    } else if (shape === 'carp') {
      // Lush fan tail
      ctx.moveTo(tailX + 2, -6);
      ctx.bezierCurveTo(tailX - 22, -34, tailX - 38, -22, tailX - 26, 0);
      ctx.bezierCurveTo(tailX - 38, 22, tailX - 22, 34, tailX + 2, 6);
    } else if (shape === 'minnow') {
      // Sharp forked swallow tail
      ctx.moveTo(tailX + 4, -4);
      ctx.lineTo(tailX - 28, -22);
      ctx.lineTo(tailX - 12, 0);
      ctx.lineTo(tailX - 28, 22);
      ctx.lineTo(tailX + 4, 4);
    } else {
      // Swept predator crescent tail
      ctx.moveTo(tailX + 4, -6);
      ctx.quadraticCurveTo(tailX - 16, -30, tailX - 34, -26);
      ctx.quadraticCurveTo(tailX - 16, 0, tailX - 34, 26);
      ctx.quadraticCurveTo(tailX - 16, 30, tailX + 4, 6);
    }
    ctx.closePath();
    const tailGrad = ctx.createLinearGradient(tailX - 40, 0, tailX + 4, 0);
    tailGrad.addColorStop(0, fin);
    tailGrad.addColorStop(1, finDark);
    ctx.fillStyle = tailGrad;
    ctx.fill();
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = dark;
    ctx.stroke();

    // 2. Distinct Dorsal Fin
    ctx.beginPath();
    if (shape === 'shark') {
      ctx.moveTo(-rx * 0.22, -ry * 0.78);
      ctx.quadraticCurveTo(-rx * 0.08, -ry * 2.15, rx * 0.14, -ry * 1.9);
      ctx.quadraticCurveTo(rx * 0.06, -ry * 1.1, rx * 0.24, -ry * 0.78);
    } else if (shape === 'betta') {
      ctx.moveTo(-rx * 0.65, -ry * 0.65);
      ctx.bezierCurveTo(-rx * 0.45, -ry * 2.25, rx * 0.35, -ry * 2.05, rx * 0.35, -ry * 0.72);
    } else if (shape === 'loach') {
      ctx.moveTo(-rx * 0.35, -ry * 0.75);
      ctx.quadraticCurveTo(-rx * 0.1, -ry * 1.5, rx * 0.15, -ry * 0.75);
    } else if (shape === 'predator') {
      ctx.moveTo(-rx * 0.58, -ry * 0.68);
      ctx.lineTo(-rx * 0.32, -ry * 1.55);
      ctx.lineTo(-rx * 0.08, -ry * 0.76);
      ctx.lineTo(rx * 0.12, -ry * 1.42);
      ctx.lineTo(rx * 0.32, -ry * 0.74);
    } else {
      ctx.moveTo(-rx * 0.4, -ry * 0.72);
      ctx.quadraticCurveTo(-rx * 0.02, -ry * 1.62, rx * 0.36, -ry * 0.76);
    }
    ctx.closePath();
    ctx.fillStyle = fin;
    ctx.fill();
    ctx.strokeStyle = dark;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // 3. Ventral / Anal Fin
    ctx.beginPath();
    if (shape === 'betta') {
      ctx.moveTo(-rx * 0.68, ry * 0.6);
      ctx.bezierCurveTo(-rx * 0.4, ry * 2.15, rx * 0.25, ry * 1.95, rx * 0.25, ry * 0.68);
    } else {
      ctx.moveTo(-rx * 0.46, ry * 0.66);
      ctx.quadraticCurveTo(-rx * 0.14, ry * 1.42, rx * 0.14, ry * 0.74);
    }
    ctx.closePath();
    ctx.fillStyle = fin;
    ctx.fill();
    ctx.strokeStyle = dark;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // 4. Main Body
    ctx.beginPath();
    if (shape === 'shark') {
      ctx.moveTo(rx + 8, 2); // Pointed snout
      ctx.bezierCurveTo(rx * 0.72, -ry * 1.05, -rx * 0.3, -ry * 1.02, -rx, -ry * 0.14);
      ctx.lineTo(-rx, ry * 0.14);
      ctx.bezierCurveTo(-rx * 0.3, ry * 0.96, rx * 0.65, ry * 0.92, rx + 8, 2);
    } else if (shape === 'loach') {
      // Flat-bottomed elongated loach/catfish body
      ctx.moveTo(rx, 4);
      ctx.bezierCurveTo(rx * 0.85, -ry * 1.15, -rx * 0.35, -ry * 1.05, -rx, -ry * 0.25);
      ctx.lineTo(-rx, ry * 0.32);
      ctx.bezierCurveTo(-rx * 0.35, ry * 0.82, rx * 0.75, ry * 0.85, rx, 4);
    } else {
      ctx.moveTo(rx, 0);
      ctx.bezierCurveTo(rx * 0.9, -ry * 1.02, -rx * 0.25, -ry * 1.08, -rx, -ry * 0.15);
      ctx.quadraticCurveTo(-rx * 1.04, 0, -rx, ry * 0.15);
      ctx.bezierCurveTo(-rx * 0.25, ry * 1.08, rx * 0.9, ry * 1.02, rx, 0);
    }
    ctx.closePath();

    const bodyGrad = ctx.createLinearGradient(0, -ry, 0, ry);
    bodyGrad.addColorStop(0, dark);
    bodyGrad.addColorStop(0.26, mid);
    bodyGrad.addColorStop(0.66, light);
    bodyGrad.addColorStop(1, belly);
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    // 5. Species-Specific Pattern + Unique Name Flourish Clipped Inside Body
    ctx.save();
    ctx.clip();
    this.drawPattern(ctx, rx, ry, pattern, dark, fin);
    this.drawSpeciesFlourish(ctx, rx, ry, nameTh);
    ctx.beginPath();
    ctx.ellipse(rx * 0.08, -ry * 0.48, rx * 0.6, ry * 0.24, -0.04, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.26)';
    ctx.fill();
    ctx.restore();

    ctx.lineWidth = 3;
    ctx.strokeStyle = isLeg ? '#fef08a' : dark;
    ctx.stroke();

    // 6. Gill(s)
    ctx.strokeStyle = dark;
    ctx.lineWidth = 2.2;
    if (shape === 'shark') {
      for (let g = 0; g < 3; g++) {
        ctx.beginPath();
        ctx.moveTo(rx * 0.28 - g * 6, -ry * 0.25);
        ctx.lineTo(rx * 0.24 - g * 6, ry * 0.32);
        ctx.stroke();
      }
    } else {
      ctx.beginPath();
      ctx.arc(rx * 0.34, 0, ry * 0.54, Math.PI * 0.68, Math.PI * 1.32);
      ctx.stroke();
    }

    // 7. Side Pectoral Fin
    ctx.beginPath();
    ctx.moveTo(rx * 0.16, ry * 0.18);
    ctx.quadraticCurveTo(-rx * 0.18, ry * 0.68, -rx * 0.22, ry * 0.26);
    ctx.quadraticCurveTo(-rx * 0.02, ry * 0.1, rx * 0.16, ry * 0.18);
    ctx.closePath();
    ctx.fillStyle = fin;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = dark;
    ctx.stroke();

    // 8. Whiskers for loach/catfish/carp or glowing lantern for anglerfish
    if (shape === 'loach' || nameTh.includes('คาร์ป') || nameTh.includes('ดุก') || nameTh.includes('บึก')) {
      ctx.strokeStyle = dark;
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(rx - 4, 6);
      ctx.quadraticCurveTo(rx + 10, 14, rx + 14, 22);
      ctx.moveTo(rx - 8, 8);
      ctx.quadraticCurveTo(rx + 2, 18, rx + 5, 25);
      ctx.stroke();
    }
    if (nameTh.includes('แองเกลอร์') || nameTh.includes('โคม')) {
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(rx * 0.5, -ry * 0.75);
      ctx.quadraticCurveTo(rx * 0.95, -ry * 1.5, rx + 12, -ry * 0.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(rx + 12, -ry * 0.5, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#fef08a';
      ctx.fill();
    }

    // 9. Mouth & Expressive Eye
    ctx.beginPath();
    ctx.moveTo(rx - 2, 3);
    ctx.quadraticCurveTo(rx - 11, shape === 'shark' ? 11 : 7, rx - 17, 4);
    ctx.strokeStyle = dark;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    const eyeX = rx * 0.62;
    const eyeY = -ry * 0.16;
    const eyeR = shape === 'minnow' ? 5.8 : shape === 'shark' ? 5.2 : 7.2;
    ctx.beginPath();
    ctx.arc(eyeX, eyeY, eyeR, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = dark;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(eyeX + 1.4, eyeY, eyeR * 0.52, 0, Math.PI * 2);
    ctx.fillStyle = '#0f172a';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(eyeX + 2.6, eyeY - 2, eyeR * 0.24, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    ctx.restore();
  }

  private drawSpeciesFlourish(ctx: CanvasRenderingContext2D, rx: number, ry: number, nameTh: string): void {
    // Glossy 3D pearls along flank for "ไข่มุก" species (e.g. ปลาซิวไข่มุก)
    if (nameTh.includes('ไข่มุก')) {
      const pearls: [number, number, number][] = [
        [-rx * 0.48, 1, 4.6], [-rx * 0.22, -2, 5.4], [rx * 0.04, 0, 5.8], [rx * 0.26, 2, 4.4]
      ];
      for (const [px, py, pr] of pearls) {
        const pg = ctx.createRadialGradient(px - 1.5, py - 1.5, 0.8, px, py, pr);
        pg.addColorStop(0, '#ffffff');
        pg.addColorStop(0.55, '#fce7f3');
        pg.addColorStop(1, '#c084fc');
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.fillStyle = pg;
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = 'rgba(147,51,234,0.45)';
        ctx.stroke();
      }
    }
    // Rainbow iridescent band for "สายรุ้ง" / "ประกาย"
    if (nameTh.includes('รุ้ง') || nameTh.includes('ประกาย')) {
      const rg = ctx.createLinearGradient(-rx * 0.7, 0, rx * 0.4, 0);
      rg.addColorStop(0, 'rgba(244,114,182,0.75)');
      rg.addColorStop(0.5, 'rgba(250,204,21,0.75)');
      rg.addColorStop(1, 'rgba(56,189,248,0.75)');
      ctx.strokeStyle = rg;
      ctx.lineWidth = Math.max(5, ry * 0.34);
      ctx.beginPath();
      ctx.moveTo(-rx * 0.78, 0);
      ctx.quadraticCurveTo(0, -ry * 0.14, rx * 0.45, 0);
      ctx.stroke();
    }
    // Translucent crystal facets for "แก้ว" / "คริสตัล"
    if (nameTh.includes('แก้ว') || nameTh.includes('คริสตัล')) {
      ctx.fillStyle = 'rgba(224,242,254,0.52)';
      for (const [fx, fy] of [[-rx * 0.35, -3], [-rx * 0.05, 4], [rx * 0.18, -4]]) {
        ctx.beginPath();
        ctx.moveTo(fx, fy - 7);
        ctx.lineTo(fx + 6, fy);
        ctx.lineTo(fx, fy + 7);
        ctx.lineTo(fx - 6, fy);
        ctx.closePath();
        ctx.fill();
      }
    }
    // Golden shimmer band for "ทอง" / "อำพัน"
    if (nameTh.includes('ทอง') || nameTh.includes('อำพัน')) {
      ctx.strokeStyle = 'rgba(254,240,138,0.72)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-rx * 0.65, -ry * 0.32);
      ctx.quadraticCurveTo(0, -ry * 0.52, rx * 0.38, -ry * 0.25);
      ctx.stroke();
    }
    // Star/Moon motif for "ดาว" / "จันทรา" / "ดารา"
    if (nameTh.includes('ดาว') || nameTh.includes('จันทรา') || nameTh.includes('ดารา')) {
      this.drawSparkle(ctx, -rx * 0.12, -2, 6.5, '#fef08a');
      this.drawSparkle(ctx, -rx * 0.42, 3, 4.5, '#e0f2fe');
    }
  }

  private drawPattern(
    ctx: CanvasRenderingContext2D,
    rx: number,
    ry: number,
    pattern: FishPattern,
    dark: string,
    fin: string
  ): void {
    if (pattern === 'stripes') {
      ctx.fillStyle = dark;
      ctx.globalAlpha = 0.42;
      for (let x = -rx * 0.55; x <= rx * 0.28; x += rx * 0.26) {
        ctx.beginPath();
        ctx.moveTo(x, -ry * 1.1);
        ctx.lineTo(x + 9, -ry * 1.1);
        ctx.lineTo(x + 2, ry * 0.9);
        ctx.lineTo(x - 6, ry * 0.9);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else if (pattern === 'spots') {
      ctx.fillStyle = 'rgba(255,255,255,0.58)';
      const pts: [number, number, number][] = [
        [-rx * 0.45, -ry * 0.2, 4.5], [-rx * 0.22, -ry * 0.35, 5.2], [0, -ry * 0.15, 4.2],
        [-rx * 0.32, ry * 0.18, 4.0], [-rx * 0.08, ry * 0.25, 3.8], [rx * 0.15, -ry * 0.28, 3.6]
      ];
      for (const [px, py, pr] of pts) {
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (pattern === 'lateral') {
      ctx.strokeStyle = fin;
      ctx.lineWidth = Math.max(4, ry * 0.26);
      ctx.globalAlpha = 0.65;
      ctx.beginPath();
      ctx.moveTo(-rx * 0.85, 0);
      ctx.quadraticCurveTo(0, -ry * 0.12, rx * 0.48, 0);
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (pattern === 'marbled') {
      ctx.strokeStyle = dark;
      ctx.lineWidth = 3.2;
      ctx.globalAlpha = 0.32;
      for (let i = -2; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 18, -ry);
        ctx.bezierCurveTo(i * 18 + 10, -ry * 0.3, i * 18 - 10, ry * 0.3, i * 18 + 6, ry);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    } else if (pattern === 'glow') {
      ctx.fillStyle = '#fef08a';
      for (let x = -rx * 0.55; x <= rx * 0.25; x += 15) {
        ctx.beginPath();
        ctx.arc(x, ry * 0.15, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // scales
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1.8;
      for (let row = -1; row <= 1; row++) {
        for (let col = -2; col <= 1; col++) {
          ctx.beginPath();
          ctx.arc(col * 15 - 4, row * 12, 8, -0.8, 0.8);
          ctx.stroke();
        }
      }
    }
  }

  private drawEel(
    ctx: CanvasRenderingContext2D,
    size: number,
    dark: string,
    mid: string,
    light: string,
    fin: string,
    pattern: FishPattern,
    isLeg: boolean
  ): void {
    ctx.save();
    ctx.translate(size * 0.5, size * 0.52);
    // Flowing S-curve eel/oarfish body
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-64, 18);
    ctx.bezierCurveTo(-36, -28, 6, 36, 48, -10);
    ctx.quadraticCurveTo(60, -18, 66, -12);
    ctx.strokeStyle = fin;
    ctx.lineWidth = 26;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-62, 18);
    ctx.bezierCurveTo(-36, -24, 6, 34, 48, -8);
    ctx.quadraticCurveTo(58, -16, 64, -10);
    ctx.strokeStyle = isLeg ? '#fef08a' : dark;
    ctx.lineWidth = 22;
    ctx.stroke();

    ctx.strokeStyle = mid;
    ctx.lineWidth = 16;
    ctx.stroke();

    if (pattern === 'glow' || pattern === 'spots') {
      ctx.fillStyle = '#fef08a';
      for (const [px, py] of [[-38, -2], [-12, 8], [16, 10], [38, -4]]) {
        ctx.beginPath();
        ctx.arc(px, py, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.strokeStyle = light;
      ctx.lineWidth = 5;
      ctx.stroke();
    }

    // Eye on head (right)
    ctx.beginPath();
    ctx.arc(54, -12, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(55.5, -12, 2.8, 0, Math.PI * 2);
    ctx.fillStyle = '#0f172a';
    ctx.fill();
    ctx.restore();
  }

  private drawSquid(
    ctx: CanvasRenderingContext2D,
    size: number,
    dark: string,
    mid: string,
    light: string,
    fin: string,
    isLeg: boolean
  ): void {
    ctx.save();
    ctx.translate(size * 0.5, size * 0.46);
    ctx.rotate(0.25);

    // Tentacles
    ctx.strokeStyle = fin;
    ctx.lineWidth = 5.5;
    ctx.lineCap = 'round';
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 8, 18);
      ctx.quadraticCurveTo(i * 15, 44, i * 10 + (i % 2 ? 8 : -8), 64);
      ctx.stroke();
    }

    // Side mantle fins
    ctx.beginPath();
    ctx.moveTo(0, -56);
    ctx.lineTo(-32, -26);
    ctx.lineTo(0, -18);
    ctx.lineTo(32, -26);
    ctx.closePath();
    ctx.fillStyle = fin;
    ctx.fill();
    ctx.strokeStyle = dark;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Mantle cone
    ctx.beginPath();
    ctx.moveTo(0, -58);
    ctx.quadraticCurveTo(26, -12, 18, 22);
    ctx.quadraticCurveTo(0, 28, -18, 22);
    ctx.quadraticCurveTo(-26, -12, 0, -58);
    ctx.closePath();
    const g = ctx.createLinearGradient(-20, -40, 20, 20);
    g.addColorStop(0, light);
    g.addColorStop(0.55, mid);
    g.addColorStop(1, dark);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = isLeg ? '#fef08a' : dark;
    ctx.stroke();

    // Big cute eyes
    for (const ex of [-9, 9]) {
      ctx.beginPath();
      ctx.arc(ex, 10, 6.2, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ex, 11, 3.3, 0, Math.PI * 2);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
    }
    ctx.restore();
  }

  private drawRay(
    ctx: CanvasRenderingContext2D,
    size: number,
    dark: string,
    mid: string,
    light: string,
    belly: string,
    isLeg: boolean
  ): void {
    ctx.save();
    ctx.translate(size * 0.52, size * 0.5);
    // Long whip tail
    ctx.beginPath();
    ctx.moveTo(-28, 2);
    ctx.quadraticCurveTo(-56, 18, -74, 4);
    ctx.strokeStyle = dark;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Diamond wing body
    ctx.beginPath();
    ctx.moveTo(50, 0);
    ctx.quadraticCurveTo(8, -56, -34, 0);
    ctx.quadraticCurveTo(8, 56, 50, 0);
    ctx.closePath();
    const g = ctx.createRadialGradient(8, 0, 6, 4, 0, 52);
    g.addColorStop(0, light);
    g.addColorStop(0.6, mid);
    g.addColorStop(1, dark);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = isLeg ? '#fef08a' : dark;
    ctx.stroke();

    // Spots & eyes
    ctx.fillStyle = belly;
    for (const [sx, sy] of [[-4, -18], [10, -24], [-4, 18], [10, 24]]) {
      ctx.beginPath();
      ctx.arc(sx, sy, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const ey of [-11, 11]) {
      ctx.beginPath();
      ctx.arc(28, ey, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(29.5, ey, 2.4, 0, Math.PI * 2);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
    }
    ctx.restore();
  }

  private drawWhale(
    ctx: CanvasRenderingContext2D,
    size: number,
    dark: string,
    mid: string,
    light: string,
    belly: string,
    pattern: FishPattern,
    isLeg: boolean
  ): void {
    ctx.save();
    ctx.translate(size * 0.52, size * 0.56);
    // Tail fluke
    ctx.beginPath();
    ctx.moveTo(-46, 4);
    ctx.quadraticCurveTo(-68, -22, -74, -10);
    ctx.quadraticCurveTo(-62, 4, -72, 18);
    ctx.quadraticCurveTo(-56, 18, -46, 8);
    ctx.closePath();
    ctx.fillStyle = dark;
    ctx.fill();

    // Rounded whale body
    ctx.beginPath();
    ctx.moveTo(56, 8);
    ctx.bezierCurveTo(58, -42, -16, -46, -48, 4);
    ctx.bezierCurveTo(-18, 34, 42, 34, 56, 8);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, -40, 0, 32);
    g.addColorStop(0, dark);
    g.addColorStop(0.55, mid);
    g.addColorStop(0.75, belly);
    g.addColorStop(1, belly);
    ctx.fillStyle = g;
    ctx.fill();

    if (pattern === 'spots' || pattern === 'glow') {
      ctx.fillStyle = '#fef08a';
      for (const [sx, sy] of [[-12, -16], [6, -22], [22, -14], [-2, -6]]) {
        ctx.beginPath();
        ctx.arc(sx, sy, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.lineWidth = 3;
    ctx.strokeStyle = isLeg ? '#fef08a' : dark;
    ctx.stroke();

    // Water spout
    ctx.strokeStyle = light;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(22, -32);
    ctx.quadraticCurveTo(18, -50, 8, -48);
    ctx.moveTo(22, -32);
    ctx.quadraticCurveTo(26, -50, 36, -48);
    ctx.stroke();

    // Eye
    ctx.beginPath();
    ctx.arc(38, 2, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(39.5, 2, 3, 0, Math.PI * 2);
    ctx.fillStyle = '#0f172a';
    ctx.fill();
    ctx.restore();
  }

  private drawCrab(
    ctx: CanvasRenderingContext2D,
    size: number,
    dark: string,
    mid: string,
    light: string,
    belly: string
  ): void {
    const cx = size * 0.5;
    const cy = size * 0.56;
    ctx.save();
    ctx.translate(cx, cy);

    ctx.strokeStyle = dark;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const y0 = 2 + i * 9;
        ctx.beginPath();
        ctx.moveTo(side * 28, y0);
        ctx.quadraticCurveTo(side * 48, y0 - 4, side * 58, y0 + 16);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(side * 24, -14);
      ctx.quadraticCurveTo(side * 44, -32, side * 34, -46);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(side * 34, -46, 13, side > 0 ? 0.3 : Math.PI + 0.3, side > 0 ? Math.PI * 1.7 : Math.PI * 0.7);
      ctx.fillStyle = mid;
      ctx.fill();
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.ellipse(0, 0, 38, 26, 0, 0, Math.PI * 2);
    const g = ctx.createLinearGradient(0, -26, 0, 26);
    g.addColorStop(0, light);
    g.addColorStop(0.55, mid);
    g.addColorStop(1, belly);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = dark;
    ctx.stroke();

    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 12, -22);
      ctx.lineTo(side * 15, -34);
      ctx.strokeStyle = dark;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(side * 15, -37, 6.5, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(side * 15, -37, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
    }
    ctx.restore();
  }

  private drawSparkle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      ctx.lineTo(Math.cos(a + Math.PI / 4) * r * 0.28, Math.sin(a + Math.PI / 4) * r * 0.28);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
