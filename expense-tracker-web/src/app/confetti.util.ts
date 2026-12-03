export function launchConfetti(): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;

  const canvas = document.createElement('canvas');
  canvas.style.position = 'fixed';
  canvas.style.inset = '0';
  canvas.style.width = '100vw';
  canvas.style.height = '100vh';
  canvas.style.pointerEvents = 'none';
  canvas.style.zIndex = '9999';
  document.body.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.remove();
    return;
  }

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  ctx.scale(dpr, dpr);

  const colors = ['#F59E0B', '#10B981', '#3B82F6', '#EC4899', '#8B5CF6', '#22D3EE'];
  const particles = Array.from({ length: 90 }, (_, i) => {
    const fromLeft = i % 2 === 0;
    const startX = fromLeft ? w * 0.2 : w * 0.8;
    const angle = fromLeft
      ? -Math.PI / 3 + (Math.random() - 0.5) * 0.7
      : (-2 * Math.PI) / 3 + (Math.random() - 0.5) * 0.7;
    const speed = 7 + Math.random() * 8;

    return {
      x: startX + (Math.random() - 0.5) * 40,
      y: h * 0.45 + (Math.random() - 0.5) * 40,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 3,
      size: 6 + Math.random() * 5,
      color: colors[i % colors.length],
      rotation: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.25,
      alpha: 1
    };
  });

  const start = performance.now();
  const maxDuration = 2400;

  const tick = (now: number) => {
    const elapsed = now - start;
    ctx.clearRect(0, 0, w, h);

    let alive = false;
    for (const p of particles) {
      p.vy += 0.28;
      p.vx *= 0.99;
      p.x += p.vx;
      p.y += p.vy;
      p.rotation += p.vRot;
      if (elapsed > 1400) {
        p.alpha = Math.max(0, 1 - (elapsed - 1400) / 1000);
      }

      if (p.alpha > 0.02 && p.y < h + 30) {
        alive = true;
        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size * 0.55);
        ctx.restore();
      }
    }

    if (alive && elapsed < maxDuration) {
      requestAnimationFrame(tick);
    } else {
      canvas.remove();
    }
  };

  requestAnimationFrame(tick);
}
