import generatePayload from 'promptpay-qr';
import QRCode from 'qrcode';

export interface SettlementCardRenderData {
  payerName: string;
  receiverName: string;
  netAmount: number;
  dateLabel: string;
  promptPayId: string;
  qrDataUrl: string;
  items: { title: string; amount: number; subtitle: string }[];
}

export function normalizePromptPayId(raw: string): string {
  return (raw || '').replace(/\D/g, '');
}

export function maskPromptPayId(raw: string): string {
  const digits = normalizePromptPayId(raw);
  if (digits.length === 10) {
    return `${digits.slice(0, 2)}X-XXX-${digits.slice(6)}`;
  }
  if (digits.length === 13) {
    return `${digits[0]}-XXXX-XXXXX-${digits.slice(10, 12)}-${digits[12]}`;
  }
  return digits;
}

export async function generatePromptPayQR(promptPayId: string, amount: number): Promise<string> {
  const digits = normalizePromptPayId(promptPayId);
  if (digits.length !== 10 && digits.length !== 13) {
    throw new Error('กรุณากรอกเบอร์โทรศัพท์ 10 หลัก หรือเลขบัตรประชาชน 13 หลัก');
  }

  const genFn =
    typeof generatePayload === 'function'
      ? generatePayload
      : (generatePayload as unknown as { default: (id: string, opts?: { amount?: number }) => string }).default;

  const cleanAmount = Number(Math.max(0, amount).toFixed(2));
  const payload = genFn(digits, cleanAmount > 0 ? { amount: cleanAmount } : {});

  return QRCode.toDataURL(payload, {
    width: 360,
    margin: 2,
    color: {
      dark: '#0F172A',
      light: '#FFFFFF'
    }
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export async function renderSettlementCardPng(data: SettlementCardRenderData): Promise<Blob> {
  const width = 760;
  const itemRows = data.items.slice(0, 5);
  const height = 840 + itemRows.length * 52;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('ไม่สามารถสร้าง Canvas สำหรับส่งออกรูปภาพได้');
  }

  // Dark Navy Metallic Background
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, '#0B1120');
  bgGrad.addColorStop(0.55, '#0F172A');
  bgGrad.addColorStop(1, '#1E293B');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle Gold / Emerald Glows
  const glow1 = ctx.createRadialGradient(120, 90, 10, 120, 90, 260);
  glow1.addColorStop(0, 'rgba(16, 185, 129, 0.16)');
  glow1.addColorStop(1, 'rgba(16, 185, 129, 0)');
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, width, height);

  const glow2 = ctx.createRadialGradient(width - 100, height - 140, 10, width - 100, height - 140, 280);
  glow2.addColorStop(0, 'rgba(245, 158, 11, 0.14)');
  glow2.addColorStop(1, 'rgba(245, 158, 11, 0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, width, height);

  // Outer Card Border
  drawRoundedRect(ctx, 24, 24, width - 48, height - 48, 28);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.38)';
  ctx.stroke();

  // Header Badge & Date
  ctx.fillStyle = '#FBBF24';
  ctx.font = '700 26px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('สรุปยอดเคลียร์บิลคู่รัก', width / 2, 86);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 18px system-ui, -apple-system, sans-serif';
  ctx.fillText(data.dateLabel, width / 2, 118);

  // Payer -> Receiver Pill
  drawRoundedRect(ctx, 90, 144, width - 180, 52, 26);
  ctx.fillStyle = 'rgba(30, 41, 59, 0.85)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(16, 185, 129, 0.45)';
  ctx.stroke();

  ctx.fillStyle = '#E2E8F0';
  ctx.font = '700 22px system-ui, -apple-system, sans-serif';
  ctx.fillText(`${data.payerName}  โอนให้  ${data.receiverName}`, width / 2, 178);

  // Net Amount
  ctx.fillStyle = '#4ADE80';
  ctx.font = '800 58px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `${data.netAmount.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ฿`,
    width / 2,
    264
  );

  // QR Container Box
  const qrBoxSize = 330;
  const qrBoxX = (width - qrBoxSize) / 2;
  const qrBoxY = 294;
  drawRoundedRect(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize + 58, 22);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  // PromptPay Header Strip inside QR box
  drawRoundedRect(ctx, qrBoxX, qrBoxY, qrBoxSize, 46, 22);
  ctx.fillStyle = '#0F3D6E';
  ctx.fill();
  ctx.fillRect(qrBoxX, qrBoxY + 24, qrBoxSize, 22);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 18px system-ui, -apple-system, sans-serif';
  ctx.fillText('Thai QR Payment  •  PromptPay', width / 2, qrBoxY + 30);

  if (data.qrDataUrl) {
    const qrImg = await loadImage(data.qrDataUrl);
    ctx.drawImage(qrImg, qrBoxX + 25, qrBoxY + 52, qrBoxSize - 50, qrBoxSize - 50);
  }

  ctx.fillStyle = '#334155';
  ctx.font = '700 18px system-ui, -apple-system, sans-serif';
  ctx.fillText(`พร้อมเพย์: ${maskPromptPayId(data.promptPayId)}`, width / 2, qrBoxY + qrBoxSize + 36);

  // Recent Items List
  let curY = qrBoxY + qrBoxSize + 98;
  if (itemRows.length > 0) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#CBD5E1';
    ctx.font = '700 18px system-ui, -apple-system, sans-serif';
    ctx.fillText(`รายการค้างล่าสุด (${itemRows.length} รายการ)`, 64, curY);
    curY += 18;

    for (const row of itemRows) {
      drawRoundedRect(ctx, 64, curY, width - 128, 42, 10);
      ctx.fillStyle = 'rgba(30, 41, 59, 0.72)';
      ctx.fill();

      ctx.fillStyle = '#F8FAFC';
      ctx.font = '600 17px system-ui, -apple-system, sans-serif';
      const title = row.title.length > 34 ? row.title.slice(0, 33) + '…' : row.title;
      ctx.fillText(title, 82, curY + 27);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#FBBF24';
      ctx.font = '700 17px system-ui, -apple-system, sans-serif';
      ctx.fillText(`${row.amount.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ฿`, width - 82, curY + 27);
      ctx.textAlign = 'left';

      curY += 50;
    }
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve(blob);
      else reject(new Error('ไม่สามารถสร้างไฟล์รูปภาพได้'));
    }, 'image/png');
  });
}
