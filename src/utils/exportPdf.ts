import { jsPDF } from 'jspdf';
import { HandwritingFont, InkStyle, NotebookDoc, PaperTone } from '../types/notebook';

const FONT_CONFIG: Record<
  HandwritingFont,
  { family: string; bodyPx: number; headingPx: number; titlePx: number }
> = {
  caveat: { family: 'Caveat', bodyPx: 22, headingPx: 27, titlePx: 34 },
  kalam: { family: 'Kalam', bodyPx: 17, headingPx: 22, titlePx: 28 },
  'patrick-hand': { family: 'Patrick Hand', bodyPx: 20, headingPx: 25, titlePx: 31 },
  'indie-flower': { family: 'Indie Flower', bodyPx: 18, headingPx: 23, titlePx: 29 },
  'shadows-into-light': { family: 'Shadows Into Light', bodyPx: 20, headingPx: 25, titlePx: 31 },
  'architects-daughter': { family: 'Architects Daughter', bodyPx: 17, headingPx: 22, titlePx: 28 },
};

const INK_HEX: Record<InkStyle, string> = {
  'fountain-blue': '#1E3A8A',
  graphite: '#1E293B',
  sepia: '#78350F',
  forest: '#14532D',
};

const PAPER_THEME: Record<
  PaperTone,
  { bg: string; rule: string; dot: string; grid: string; marginRed: string }
> = {
  ivory: {
    bg: '#FFFDF9',
    rule: 'rgba(148, 163, 184, 0.35)',
    dot: 'rgba(100, 116, 139, 0.4)',
    grid: 'rgba(148, 163, 184, 0.25)',
    marginRed: 'rgba(225, 29, 72, 0.45)',
  },
  cream: {
    bg: '#FAF5E8',
    rule: 'rgba(180, 155, 110, 0.32)',
    dot: 'rgba(140, 115, 75, 0.4)',
    grid: 'rgba(180, 155, 110, 0.25)',
    marginRed: 'rgba(225, 29, 72, 0.42)',
  },
  'legal-yellow': {
    bg: '#FEF9C3',
    rule: 'rgba(161, 138, 52, 0.32)',
    dot: 'rgba(133, 112, 36, 0.4)',
    grid: 'rgba(161, 138, 52, 0.25)',
    marginRed: 'rgba(225, 29, 72, 0.45)',
  },
  blueprint: {
    bg: '#EFF6FF',
    rule: 'rgba(59, 130, 246, 0.26)',
    dot: 'rgba(37, 99, 235, 0.35)',
    grid: 'rgba(59, 130, 246, 0.20)',
    marginRed: 'rgba(29, 78, 216, 0.4)',
  },
};

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

function drawPaperBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  notebook: NotebookDoc
) {
  const theme = PAPER_THEME[notebook.paperTone] ?? PAPER_THEME.ivory;
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, width, height);

  if (notebook.layout === 'lined') {
    ctx.strokeStyle = theme.rule;
    ctx.lineWidth = 1;
    for (let y = 72; y < height - 40; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    ctx.strokeStyle = theme.marginRed;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(74, 0);
    ctx.lineTo(74, height);
    ctx.stroke();

    // 3 binder punch holes
    for (const holeY of [180, height / 2, height - 180]) {
      ctx.fillStyle = '#E2E8F0';
      ctx.beginPath();
      ctx.arc(28, holeY, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.6)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  } else if (notebook.layout === 'cornell') {
    ctx.strokeStyle = theme.rule;
    ctx.lineWidth = 1;
    for (let y = 136; y < height - 40; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    // Header divider
    ctx.strokeStyle = 'rgba(30, 58, 138, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(36, 128);
    ctx.lineTo(width - 36, 128);
    ctx.stroke();
    // Cornell Cue vertical rule
    ctx.strokeStyle = theme.marginRed;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(230, 128);
    ctx.lineTo(230, height - 48);
    ctx.stroke();
  } else if (notebook.layout === 'dotgrid') {
    ctx.fillStyle = theme.dot;
    for (let y = 22; y < height; y += 22) {
      for (let x = 22; x < width; x += 22) {
        ctx.beginPath();
        ctx.arc(x, y, 1.25, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (notebook.layout === 'graph') {
    ctx.strokeStyle = theme.grid;
    ctx.lineWidth = 1;
    for (let x = 22; x < width; x += 22) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 22; y < height; y += 22) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
  }
}

export async function exportNotebookToPdf(notebook: NotebookDoc): Promise<void> {
  const fontMeta = FONT_CONFIG[notebook.fontStyle] ?? FONT_CONFIG.caveat;
  const inkColor = INK_HEX[notebook.inkStyle] ?? INK_HEX['fountain-blue'];

  // Ensure the selected Google Font is fully loaded before Canvas rendering
  await document.fonts.ready;
  await Promise.allSettled([
    document.fonts.load(`${fontMeta.bodyPx}px "${fontMeta.family}"`),
    document.fonts.load(`700 ${fontMeta.headingPx}px "${fontMeta.family}"`),
    document.fonts.load('12px "IBM Plex Mono"'),
  ]);

  const PAGE_W = 794; // A4 @ 96dpi logical width
  const PAGE_H = 1123; // A4 @ 96dpi logical height
  const SCALE = 2;

  const isCornell = notebook.layout === 'cornell';
  const leftMargin = isCornell ? 252 : notebook.layout === 'lined' ? 94 : 56;
  const rightMargin = 48;
  const contentWidth = PAGE_W - leftMargin - rightMargin;
  const bottomLimit = PAGE_H - 64;

  const pages: HTMLCanvasElement[] = [];

  const createPage = (pageNum: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; startY: number } => {
    const canvas = document.createElement('canvas');
    canvas.width = PAGE_W * SCALE;
    canvas.height = PAGE_H * SCALE;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(SCALE, SCALE);
    drawPaperBackground(ctx, PAGE_W, PAGE_H, notebook);

    if (pageNum === 1) {
      const titleLeft = isCornell ? 42 : leftMargin;
      ctx.fillStyle = inkColor;
      ctx.font = `700 ${fontMeta.titlePx}px "${fontMeta.family}", cursive`;
      const titleLines = wrapLines(ctx, notebook.title, PAGE_W - titleLeft - rightMargin);
      let y = 62;
      for (const tl of titleLines.slice(0, 2)) {
        ctx.fillText(tl, titleLeft, y);
        y += 34;
      }

      ctx.fillStyle = '#64748B';
      ctx.font = '11px "IBM Plex Mono", monospace';
      ctx.fillText(
        `${notebook.sourceFileName}  ·  ${notebook.pageCount} pg  ·  ${notebook.layout.toUpperCase()}`,
        titleLeft,
        isCornell ? 114 : y + 4
      );

      if (!isCornell) {
        ctx.strokeStyle = inkColor;
        ctx.globalAlpha = 0.22;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(leftMargin, y + 18);
        ctx.lineTo(PAGE_W - rightMargin, y + 18);
        ctx.stroke();
        ctx.globalAlpha = 1;
        return { canvas, ctx, startY: y + 52 };
      }
      return { canvas, ctx, startY: 164 };
    }

    // Continuation header on pages 2+
    ctx.fillStyle = '#64748B';
    ctx.font = '11px "IBM Plex Mono", monospace';
    ctx.fillText(`${notebook.title} (continued)`, isCornell ? 42 : leftMargin, 38);
    return { canvas, ctx, startY: isCornell ? 160 : 78 };
  };

  let pageIndex = 1;
  let current = createPage(pageIndex);
  pages.push(current.canvas);
  let y = current.startY;

  const ensureSpace = (neededHeight: number) => {
    if (y + neededHeight > bottomLimit) {
      pageIndex += 1;
      current = createPage(pageIndex);
      pages.push(current.canvas);
      y = current.startY;
    }
  };

  // Summary block on Page 1
  if (notebook.plainEnglishSummary) {
    current.ctx.font = `400 ${fontMeta.bodyPx}px "${fontMeta.family}", cursive`;
    const sumLines = wrapLines(current.ctx, `Big Picture: ${notebook.plainEnglishSummary}`, contentWidth);
    ensureSpace(sumLines.length * 28 + 18);
    if (isCornell) {
      current.ctx.fillStyle = '#64748B';
      current.ctx.font = '11px "IBM Plex Mono", monospace';
      current.ctx.fillText('OVERVIEW', 42, y - 4);
    }
    current.ctx.fillStyle = inkColor;
    current.ctx.font = `400 ${fontMeta.bodyPx}px "${fontMeta.family}", cursive`;
    for (const line of sumLines) {
      ensureSpace(30);
      current.ctx.fillText(line, leftMargin, y);
      y += 28;
    }
    y += 16;
  }

  // Render Sections
  notebook.sections.forEach((sec, idx) => {
    ensureSpace(64);
    const sectionStartY = y;

    // Cornell Cue column on the left
    if (isCornell) {
      current.ctx.fillStyle = '#64748B';
      current.ctx.font = '10px "IBM Plex Mono", monospace';
      current.ctx.fillText(`CUE 0${idx + 1}`, 42, sectionStartY - 14);

      current.ctx.fillStyle = inkColor;
      current.ctx.font = `600 ${fontMeta.bodyPx}px "${fontMeta.family}", cursive`;
      const cueLines = wrapLines(current.ctx, sec.cue, 168);
      let cueY = sectionStartY + 10;
      for (const cl of cueLines) {
        current.ctx.fillText(cl, 42, cueY);
        cueY += 26;
      }
    }

    // Section Heading + hand-drawn underline
    current.ctx.fillStyle = inkColor;
    current.ctx.font = `700 ${fontMeta.headingPx}px "${fontMeta.family}", cursive`;
    const headingText = `${idx + 1}. ${sec.heading}`;
    const headingLines = wrapLines(current.ctx, headingText, contentWidth);
    for (const hl of headingLines) {
      ensureSpace(34);
      current.ctx.fillText(hl, leftMargin, y);
      y += 32;
    }

    // Subtle wavy underline
    current.ctx.strokeStyle = inkColor;
    current.ctx.globalAlpha = 0.55;
    current.ctx.lineWidth = 1.6;
    current.ctx.beginPath();
    current.ctx.moveTo(leftMargin, y - 22);
    current.ctx.quadraticCurveTo(leftMargin + 70, y - 27, leftMargin + 150, y - 22);
    current.ctx.stroke();
    current.ctx.globalAlpha = 1;

    // Bullets
    current.ctx.font = `400 ${fontMeta.bodyPx}px "${fontMeta.family}", cursive`;
    for (const bullet of sec.bullets) {
      const bulletLines = wrapLines(current.ctx, `•  ${bullet}`, contentWidth);
      for (const bl of bulletLines) {
        ensureSpace(28);
        current.ctx.fillStyle = inkColor;
        current.ctx.fillText(bl, leftMargin + 4, y);
        y += 28;
      }
    }

    // Highlight callout
    if (sec.highlight) {
      const hlLines = wrapLines(current.ctx, `Key Rule: ${sec.highlight}`, contentWidth - 24);
      const boxH = hlLines.length * 26 + 18;
      ensureSpace(boxH + 12);
      current.ctx.save();
      current.ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      current.ctx.fillRect(leftMargin, y - 16, contentWidth, boxH);
      current.ctx.setLineDash([5, 4]);
      current.ctx.strokeStyle = inkColor;
      current.ctx.globalAlpha = 0.45;
      current.ctx.strokeRect(leftMargin, y - 16, contentWidth, boxH);
      current.ctx.restore();

      current.ctx.fillStyle = inkColor;
      current.ctx.font = `600 ${fontMeta.bodyPx}px "${fontMeta.family}", cursive`;
      let hy = y + 6;
      for (const line of hlLines) {
        current.ctx.fillText(line, leftMargin + 12, hy);
        hy += 26;
      }
      y += boxH + 6;
    }

    // Diagram flow note
    if (sec.diagramNote) {
      ensureSpace(34);
      current.ctx.fillStyle = '#334155';
      current.ctx.font = '12px "IBM Plex Mono", monospace';
      const diagLines = wrapLines(current.ctx, sec.diagramNote, contentWidth - 16);
      for (const dl of diagLines) {
        ensureSpace(22);
        current.ctx.fillText(dl, leftMargin + 8, y);
        y += 20;
      }
      y += 6;
    }

    // Margin annotations attached to this section
    const secAnnotations = notebook.annotations.filter((a) => a.sectionId === sec.id);
    for (const ann of secAnnotations) {
      const annText = `${ann.kind === 'ai-pin' ? 'AI Note: ' : 'Note: '}${ann.text}`;
      current.ctx.font = `400 ${Math.max(16, fontMeta.bodyPx - 2)}px "${fontMeta.family}", cursive`;
      const annLines = wrapLines(current.ctx, annText, contentWidth - 24);
      const boxH = annLines.length * 24 + 14;
      ensureSpace(boxH + 10);

      current.ctx.fillStyle = 'rgba(254, 243, 199, 0.72)';
      current.ctx.fillRect(leftMargin, y - 14, contentWidth, boxH);
      current.ctx.strokeStyle = 'rgba(217, 119, 6, 0.55)';
      current.ctx.lineWidth = 1;
      current.ctx.strokeRect(leftMargin, y - 14, contentWidth, boxH);

      current.ctx.fillStyle = '#1E293B';
      let ay = y + 6;
      for (const al of annLines) {
        current.ctx.fillText(al, leftMargin + 10, ay);
        ay += 24;
      }
      y += boxH + 8;
    }

    y += 18;
  });

  // Key Takeaways footer
  if (notebook.keyTakeaways.length > 0) {
    ensureSpace(80);
    current.ctx.strokeStyle = inkColor;
    current.ctx.globalAlpha = 0.25;
    current.ctx.lineWidth = 1.5;
    current.ctx.beginPath();
    current.ctx.moveTo(isCornell ? 42 : leftMargin, y - 8);
    current.ctx.lineTo(PAGE_W - rightMargin, y - 8);
    current.ctx.stroke();
    current.ctx.globalAlpha = 1;

    y += 16;
    current.ctx.fillStyle = inkColor;
    current.ctx.font = `700 ${fontMeta.headingPx}px "${fontMeta.family}", cursive`;
    current.ctx.fillText('Key Takeaways', leftMargin, y);
    y += 30;

    current.ctx.font = `400 ${fontMeta.bodyPx}px "${fontMeta.family}", cursive`;
    for (const tk of notebook.keyTakeaways) {
      const tkLines = wrapLines(current.ctx, `✓  ${tk}`, contentWidth);
      for (const line of tkLines) {
        ensureSpace(28);
        current.ctx.fillText(line, leftMargin, y);
        y += 28;
      }
    }
  }

  // Stamp page numbers & compile PDF
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const totalPages = pages.length;
  pages.forEach((canvas, idx) => {
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#64748B';
    ctx.font = '11px "IBM Plex Mono", monospace';
    ctx.fillText(`Page ${idx + 1} of ${totalPages}`, PAGE_W - 120, PAGE_H - 24);

    if (idx > 0) pdf.addPage();
    const imgData = canvas.toDataURL('image/jpeg', 0.92);
    pdf.addImage(imgData, 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
  });

  const safeFile =
    notebook.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 60) || 'folioink_notes';

  pdf.save(`${safeFile}_handwritten.pdf`);
}
