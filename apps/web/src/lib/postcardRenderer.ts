export type PostcardAspect = 'landscape' | 'portrait';
export type PostcardPaperStyle = 'cosmic' | 'ivory';

export interface PostcardSubject {
  planetName: string;
  catName: string;
  themeLabel: string;
  creatorName: string;
  createdDateLabel: string;
  catPhoto?: string;
}

export interface PostcardOptions {
  aspect: PostcardAspect;
  paperStyle: PostcardPaperStyle;
  message: string;
  showDate: boolean;
  showCatPhoto: boolean;
}

export function postcardFilename(planetName: string, aspect: PostcardAspect): string {
  const slug = planetName
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-')
    .replace(/(^-|-$)/g, '');
  return `${slug || 'cat-planet'}-postcard-${aspect}.png`;
}

/**
 * Word- and CJK-aware line wrapping helper.
 * Accepts any measureText function so it can be unit-tested without a DOM canvas.
 */
export function wrapPostcardText(
  measureWidth: (text: string) => number,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const cleaned = text.trim();
  if (!cleaned || maxLines <= 0) return [];
  const lines: string[] = [];
  const tokens = cleaned.split(/(\s+)/);
  let current = '';

  for (const token of tokens) {
    if (!token) continue;
    const units =
      token.trim().length > 0 && /[\u4e00-\u9fff]/.test(token) ? Array.from(token) : [token];

    for (const unit of units) {
      const test = current + unit;
      if (measureWidth(test) > maxWidth && current.trim().length > 0) {
        lines.push(current.trim());
        current = unit.trimStart();
        if (lines.length >= maxLines) break;
      } else {
        current = test;
      }
    }
    if (lines.length >= maxLines) break;
  }

  if (current.trim().length > 0 && lines.length < maxLines) {
    lines.push(current.trim());
  }

  return lines.slice(0, maxLines);
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
) {
  const srcRatio = img.width / img.height;
  const dstRatio = dw / dh;
  let sx = 0,
    sy = 0,
    sw = img.width,
    sh = img.height;

  if (srcRatio > dstRatio) {
    sw = img.height * dstRatio;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / dstRatio;
    sy = (img.height - sh) / 2;
  }

  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * Renders a high-resolution editorial postcard PNG (1600x1080 or 1080x1620)
 * combining the live 3D planet snapshot with curated typography and optional cat portrait.
 */
export async function renderPostcardDataUrl(
  sceneSnapshotDataUrl: string,
  subject: PostcardSubject,
  options: PostcardOptions,
): Promise<string> {
  const isPortrait = options.aspect === 'portrait';
  const isIvory = options.paperStyle === 'ivory';

  const W = isPortrait ? 1080 : 1600;
  const H = isPortrait ? 1620 : 1080;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const measure = (s: string) => ctx.measureText(s).width;

  const planetImg = await loadImage(sceneSnapshotDataUrl);
  let catPhotoImg: HTMLImageElement | null = null;
  if (options.showCatPhoto && subject.catPhoto) {
    try {
      catPhotoImg = await loadImage(subject.catPhoto);
    } catch {
      catPhotoImg = null;
    }
  }

  const bg = isIvory ? '#F4EFE6' : '#080B13';
  const textPrimary = isIvory ? '#191A1F' : '#F6F1E8';
  const textSecondary = isIvory ? '#5F626E' : '#A4ACBD';
  const accent = isIvory ? '#9B7034' : '#E2B46D';
  const ruleColor = isIvory ? 'rgba(25,26,31,0.12)' : 'rgba(242,237,228,0.12)';

  const serifFont = '"Cormorant Garamond", "Noto Serif SC", Georgia, "Songti SC", serif';
  const sansFont = '"Plus Jakarta Sans", "Noto Sans SC", -apple-system, BlinkMacSystemFont, sans-serif';

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const margin = isPortrait ? 44 : 48;
  ctx.strokeStyle = ruleColor;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(margin, margin, W - margin * 2, H - margin * 2);

  if (!isPortrait) {
    // LANDSCAPE EDITORIAL POSTCARD (1600 x 1080)
    const frameX = margin + 32;
    const frameY = margin + 32;
    const frameW = 940;
    const frameH = H - (margin + 32) * 2;

    ctx.save();
    drawRoundedRectPath(ctx, frameX, frameY, frameW, frameH, 12);
    ctx.clip();
    drawCoverImage(ctx, planetImg, frameX, frameY, frameW, frameH);
    ctx.restore();

    ctx.strokeStyle = isIvory ? 'rgba(25,26,31,0.08)' : 'rgba(255,255,255,0.1)';
    ctx.lineWidth = 1.5;
    drawRoundedRectPath(ctx, frameX, frameY, frameW, frameH, 12);
    ctx.stroke();

    const colX = frameX + frameW + 58;
    const colW = W - margin - 42 - colX;
    let cursorY = frameY + 26;

    ctx.fillStyle = accent;
    ctx.font = `600 18px ${sansFont}`;
    ctx.fillText('CAT PLANET', colX, cursorY);

    cursorY += 28;
    ctx.strokeStyle = ruleColor;
    ctx.beginPath();
    ctx.moveTo(colX, cursorY);
    ctx.lineTo(colX + 48, cursorY);
    ctx.stroke();

    if (catPhotoImg) {
      cursorY += 36;
      const photoSize = 112;
      ctx.save();
      ctx.beginPath();
      ctx.arc(colX + photoSize / 2, cursorY + photoSize / 2, photoSize / 2, 0, Math.PI * 2);
      ctx.clip();
      drawCoverImage(ctx, catPhotoImg, colX, cursorY, photoSize, photoSize);
      ctx.restore();

      ctx.strokeStyle = accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(colX + photoSize / 2, cursorY + photoSize / 2, photoSize / 2 + 4, 0, Math.PI * 2);
      ctx.stroke();
      cursorY += photoSize + 44;
    } else {
      cursorY += 72;
    }

    ctx.fillStyle = textPrimary;
    ctx.font = `600 62px ${serifFont}`;
    const titleLines = wrapPostcardText(measure, subject.planetName, colW, 2);
    for (const line of titleLines) {
      ctx.fillText(line, colX, cursorY);
      cursorY += 70;
    }

    cursorY += 6;
    ctx.fillStyle = textSecondary;
    ctx.font = `500 21px ${sansFont}`;
    ctx.fillText(`${subject.catName}  ·  ${subject.themeLabel}`, colX, cursorY);

    if (options.message.trim()) {
      cursorY += 54;
      ctx.strokeStyle = ruleColor;
      ctx.beginPath();
      ctx.moveTo(colX, cursorY - 24);
      ctx.lineTo(colX + colW, cursorY - 24);
      ctx.stroke();

      ctx.fillStyle = isIvory ? '#343640' : '#D5D0C7';
      ctx.font = `400 24px ${sansFont}`;
      const msgLines = wrapPostcardText(measure, options.message, colW, 5);
      for (const line of msgLines) {
        ctx.fillText(line, colX, cursorY);
        cursorY += 38;
      }
    }

    const footerY = frameY + frameH - 18;
    ctx.strokeStyle = ruleColor;
    ctx.beginPath();
    ctx.moveTo(colX, footerY - 38);
    ctx.lineTo(colX + colW, footerY - 38);
    ctx.stroke();

    ctx.fillStyle = textSecondary;
    ctx.font = `400 18px ${sansFont}`;
    const footerText =
      options.showDate && subject.createdDateLabel
        ? `${subject.creatorName}  ·  ${subject.createdDateLabel}`
        : subject.creatorName;
    ctx.fillText(footerText, colX, footerY);
  } else {
    // PORTRAIT STORY POSTCARD (1080 x 1620)
    const padX = margin + 40;
    const frameW = W - padX * 2;
    const frameH = 920;
    const frameY = margin + 40;

    ctx.save();
    drawRoundedRectPath(ctx, padX, frameY, frameW, frameH, 14);
    ctx.clip();
    drawCoverImage(ctx, planetImg, padX, frameY, frameW, frameH);
    ctx.restore();

    ctx.strokeStyle = isIvory ? 'rgba(25,26,31,0.08)' : 'rgba(255,255,255,0.1)';
    ctx.lineWidth = 1.5;
    drawRoundedRectPath(ctx, padX, frameY, frameW, frameH, 14);
    ctx.stroke();

    let cursorY = frameY + frameH + 76;

    const textMaxW = catPhotoImg ? frameW - 150 : frameW;
    if (catPhotoImg) {
      const pSize = 116;
      const px = padX + frameW - pSize;
      const py = cursorY - 46;
      ctx.save();
      ctx.beginPath();
      ctx.arc(px + pSize / 2, py + pSize / 2, pSize / 2, 0, Math.PI * 2);
      ctx.clip();
      drawCoverImage(ctx, catPhotoImg, px, py, pSize, pSize);
      ctx.restore();

      ctx.strokeStyle = accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px + pSize / 2, py + pSize / 2, pSize / 2 + 4, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = textPrimary;
    ctx.font = `600 68px ${serifFont}`;
    const titleLines = wrapPostcardText(measure, subject.planetName, textMaxW, 2);
    for (const line of titleLines) {
      ctx.fillText(line, padX, cursorY);
      cursorY += 76;
    }

    ctx.fillStyle = textSecondary;
    ctx.font = `500 24px ${sansFont}`;
    ctx.fillText(`${subject.catName}  ·  ${subject.themeLabel}`, padX, cursorY + 4);

    if (options.message.trim()) {
      cursorY += 68;
      ctx.fillStyle = isIvory ? '#343640' : '#D5D0C7';
      ctx.font = `400 27px ${sansFont}`;
      const msgLines = wrapPostcardText(measure, options.message, frameW, 4);
      for (const line of msgLines) {
        ctx.fillText(line, padX, cursorY);
        cursorY += 42;
      }
    }

    const footerY = H - margin - 42;
    ctx.strokeStyle = ruleColor;
    ctx.beginPath();
    ctx.moveTo(padX, footerY - 42);
    ctx.lineTo(padX + frameW, footerY - 42);
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.font = `600 20px ${sansFont}`;
    ctx.fillText('CAT PLANET', padX, footerY);

    ctx.fillStyle = textSecondary;
    ctx.font = `400 20px ${sansFont}`;
    const rightMeta =
      options.showDate && subject.createdDateLabel
        ? `${subject.creatorName}  ·  ${subject.createdDateLabel}`
        : subject.creatorName;
    const rightWidth = ctx.measureText(rightMeta).width;
    ctx.fillText(rightMeta, padX + frameW - rightWidth, footerY);
  }

  return canvas.toDataURL('image/png');
}
