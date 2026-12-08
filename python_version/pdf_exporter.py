"""Multi-page A4 notebook PDF exporter using ReportLab."""

from __future__ import annotations

import io
from pathlib import Path
from typing import Any

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas


PAGE_W, PAGE_H = A4  # 595.27 x 841.89 pts

INK_COLORS = {
    "fountain-blue": colors.HexColor("#1E3A8A"),
    "graphite": colors.HexColor("#1E293B"),
    "sepia": colors.HexColor("#78350F"),
    "forest": colors.HexColor("#14532D"),
}

PAPER_THEMES = {
    "ivory": {
        "bg": colors.HexColor("#FFFDF9"),
        "rule": colors.Color(0.58, 0.64, 0.72, alpha=0.35),
        "margin": colors.Color(0.88, 0.11, 0.28, alpha=0.45),
    },
    "cream": {
        "bg": colors.HexColor("#FAF5E8"),
        "rule": colors.Color(0.71, 0.61, 0.43, alpha=0.35),
        "margin": colors.Color(0.88, 0.11, 0.28, alpha=0.42),
    },
    "legal-yellow": {
        "bg": colors.HexColor("#FEF9C3"),
        "rule": colors.Color(0.63, 0.54, 0.20, alpha=0.35),
        "margin": colors.Color(0.88, 0.11, 0.28, alpha=0.45),
    },
    "blueprint": {
        "bg": colors.HexColor("#EFF6FF"),
        "rule": colors.Color(0.23, 0.51, 0.96, alpha=0.28),
        "margin": colors.Color(0.11, 0.31, 0.85, alpha=0.40),
    },
}

FONT_TTF_MAP = {
    "caveat": "Caveat-Regular.ttf",
    "kalam": "Kalam-Regular.ttf",
    "patrick-hand": "PatrickHand-Regular.ttf",
    "indie-flower": "IndieFlower-Regular.ttf",
    "shadows-into-light": "ShadowsIntoLight-Regular.ttf",
    "architects-daughter": "ArchitectsDaughter-Regular.ttf",
}


def _resolve_font(font_style: str) -> tuple[str, str]:
    """Use a local .ttf handwriting font if placed in python_version/fonts/, else Times-Italic."""
    fonts_dir = Path(__file__).parent / "fonts"
    ttf_name = FONT_TTF_MAP.get(font_style)
    if ttf_name:
        ttf_path = fonts_dir / ttf_name
        if ttf_path.exists():
            reg_name = f"folio_{font_style}"
            if reg_name not in pdfmetrics.getRegisteredFontNames():
                pdfmetrics.registerFont(TTFont(reg_name, str(ttf_path)))
            return reg_name, reg_name
    return "Times-Italic", "Times-BoldItalic"


def _wrap_text(
    c: canvas.Canvas, text: str, font_name: str, font_size: float, max_width: float
) -> list[str]:
    words = text.split()
    if not words:
        return [""]
    lines: list[str] = []
    current = words[0]
    for word in words[1:]:
        candidate = f"{current} {word}"
        if c.stringWidth(candidate, font_name, font_size) <= max_width:
            current = candidate
        else:
            lines.append(current)
            current = word
    lines.append(current)
    return lines


def _draw_background(c: canvas.Canvas, layout: str, paper_tone: str) -> None:
    theme = PAPER_THEMES.get(paper_tone, PAPER_THEMES["ivory"])
    c.setFillColor(theme["bg"])
    c.rect(0, 0, PAGE_W, PAGE_H, fill=1, stroke=0)

    if layout == "lined":
        c.setStrokeColor(theme["rule"])
        c.setLineWidth(0.75)
        y = PAGE_H - 64
        while y > 36:
            c.line(0, y, PAGE_W, y)
            y -= 24
        c.setStrokeColor(theme["margin"])
        c.setLineWidth(1.2)
        c.line(58, 0, 58, PAGE_H)
        for hole_y in (PAGE_H - 135, PAGE_H / 2, 135):
            c.setFillColor(colors.HexColor("#E2E8F0"))
            c.setStrokeColor(colors.HexColor("#94A3B8"))
            c.circle(22, hole_y, 7.5, fill=1, stroke=1)
    elif layout == "cornell":
        c.setStrokeColor(theme["rule"])
        c.setLineWidth(0.75)
        y = PAGE_H - 108
        while y > 40:
            c.line(0, y, PAGE_W, y)
            y -= 24
        c.setStrokeColor(colors.Color(0.12, 0.23, 0.54, alpha=0.35))
        c.setLineWidth(1.5)
        c.line(28, PAGE_H - 96, PAGE_W - 28, PAGE_H - 96)
        c.setStrokeColor(theme["margin"])
        c.setLineWidth(1.2)
        c.line(172, 36, 172, PAGE_H - 96)
    elif layout == "dotgrid":
        c.setFillColor(theme["rule"])
        y = PAGE_H - 18
        while y > 16:
            x = 18
            while x < PAGE_W - 12:
                c.circle(x, y, 0.9, fill=1, stroke=0)
                x += 16.5
            y -= 16.5
    elif layout == "graph":
        c.setStrokeColor(theme["rule"])
        c.setLineWidth(0.5)
        x = 16.5
        while x < PAGE_W:
            c.line(x, 0, x, PAGE_H)
            x += 16.5
        y = 16.5
        while y < PAGE_H:
            c.line(0, y, PAGE_W, y)
            y += 16.5


def export_notebook_to_pdf_bytes(notebook: dict[str, Any]) -> bytes:
    """Render a notebook dictionary into multi-page A4 PDF bytes."""
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=A4)
    c.setTitle(notebook.get("title", "FolioInk Notes"))

    layout = notebook.get("layout", "cornell")
    paper_tone = notebook.get("paperTone", "ivory")
    ink = INK_COLORS.get(notebook.get("inkStyle", "fountain-blue"), INK_COLORS["fountain-blue"])
    body_font, bold_font = _resolve_font(notebook.get("fontStyle", "caveat"))

    is_cornell = layout == "cornell"
    left_x = 190 if is_cornell else (72 if layout == "lined" else 44)
    right_margin = 36
    content_w = PAGE_W - left_x - right_margin
    bottom_limit = 52
    page_num = 1

    def start_page(first: bool) -> float:
        _draw_background(c, layout, paper_tone)
        title_x = 32 if is_cornell else left_x
        if first:
            c.setFillColor(ink)
            c.setFont(bold_font, 22)
            y_pos = PAGE_H - 46
            for line in _wrap_text(c, notebook.get("title", "Untitled"), bold_font, 22, PAGE_W - title_x - right_margin)[:2]:
                c.drawString(title_x, y_pos, line)
                y_pos -= 24
            c.setFillColor(colors.HexColor("#64748B"))
            c.setFont("Courier", 8.5)
            meta = f"{notebook.get('sourceFileName', 'document.pdf')}  |  {notebook.get('pageCount', 1)} pg  |  {layout.upper()}"
            c.drawString(title_x, PAGE_H - 86 if is_cornell else y_pos + 2, meta)
            return PAGE_H - 122 if is_cornell else y_pos - 26
        else:
            c.setFillColor(colors.HexColor("#64748B"))
            c.setFont("Courier", 8.5)
            c.drawString(title_x, PAGE_H - 28, f"{notebook.get('title', 'Notes')} (continued)")
            return PAGE_H - 120 if is_cornell else PAGE_H - 58

    def finish_page(num: int) -> None:
        c.setFillColor(colors.HexColor("#64748B"))
        c.setFont("Courier", 8.5)
        c.drawRightString(PAGE_W - 32, 20, f"Page {num}")
        c.showPage()

    y = start_page(first=True)

    def ensure_space(needed: float) -> None:
        nonlocal y, page_num
        if y - needed < bottom_limit:
            finish_page(page_num)
            page_num += 1
            y = start_page(first=False)

    # Big picture summary
    plain_summary = str(notebook.get("plainEnglishSummary", "")).strip()
    if plain_summary:
        lines = _wrap_text(c, f"Big Picture: {plain_summary}", body_font, 12.5, content_w)
        ensure_space(len(lines) * 18 + 14)
        if is_cornell:
            c.setFillColor(colors.HexColor("#64748B"))
            c.setFont("Courier", 8)
            c.drawString(32, y + 2, "OVERVIEW")
        c.setFillColor(ink)
        c.setFont(body_font, 12.5)
        for line in lines:
            ensure_space(20)
            c.drawString(left_x, y, line)
            y -= 18
        y -= 12

    # Sections
    annotations = notebook.get("annotations", [])
    for idx, sec in enumerate(notebook.get("sections", []), start=1):
        ensure_space(54)
        sec_start_y = y

        if is_cornell:
            c.setFillColor(colors.HexColor("#64748B"))
            c.setFont("Courier", 7.5)
            c.drawString(32, sec_start_y + 10, f"CUE 0{idx}")
            c.setFillColor(ink)
            c.setFont(bold_font, 11.5)
            cue_y = sec_start_y - 4
            for cl in _wrap_text(c, str(sec.get("cue", "")), bold_font, 11.5, 126):
                c.drawString(32, cue_y, cl)
                cue_y -= 15

        c.setFillColor(ink)
        c.setFont(bold_font, 15.5)
        for hl in _wrap_text(c, f"{idx}. {sec.get('heading', '')}", bold_font, 15.5, content_w):
            ensure_space(24)
            c.drawString(left_x, y, hl)
            y -= 21

        # Hand underline
        c.saveState()
        c.setStrokeColor(ink)
        c.setLineWidth(1.0)
        c.line(left_x, y + 15, min(left_x + 120, PAGE_W - right_margin), y + 15)
        c.restoreState()

        c.setFont(body_font, 12.5)
        for bullet in sec.get("bullets", []):
            for bl in _wrap_text(c, f"-  {bullet}", body_font, 12.5, content_w):
                ensure_space(19)
                c.setFillColor(ink)
                c.drawString(left_x + 4, y, bl)
                y -= 18

        highlight = sec.get("highlight")
        if highlight:
            hl_lines = _wrap_text(c, f"Key Rule: {highlight}", bold_font, 12, content_w - 16)
            box_h = len(hl_lines) * 16 + 12
            ensure_space(box_h + 10)
            c.saveState()
            c.setFillColor(colors.Color(1, 1, 1, alpha=0.6))
            c.setStrokeColor(ink)
            c.setDash(4, 3)
            c.rect(left_x, y - box_h + 12, content_w, box_h, fill=1, stroke=1)
            c.restoreState()
            c.setFillColor(ink)
            c.setFont(bold_font, 12)
            hy = y - 2
            for line in hl_lines:
                c.drawString(left_x + 8, hy, line)
                hy -= 16
            y -= box_h + 6

        diagram = sec.get("diagramNote") or sec.get("diagram_note")
        if diagram:
            c.setFillColor(colors.HexColor("#334155"))
            c.setFont("Courier", 9)
            for dl in _wrap_text(c, str(diagram), "Courier", 9, content_w - 12):
                ensure_space(16)
                c.drawString(left_x + 6, y, dl)
                y -= 14
            y -= 4

        sec_id = sec.get("id")
        for ann in [a for a in annotations if a.get("sectionId") == sec_id]:
            prefix = "AI Note: " if ann.get("kind") == "ai-pin" else "Note: "
            ann_lines = _wrap_text(c, f"{prefix}{ann.get('text', '')}", body_font, 11, content_w - 16)
            box_h = len(ann_lines) * 15 + 10
            ensure_space(box_h + 8)
            c.saveState()
            c.setFillColor(colors.Color(0.996, 0.953, 0.780, alpha=0.85))
            c.setStrokeColor(colors.Color(0.851, 0.467, 0.024, alpha=0.6))
            c.rect(left_x, y - box_h + 10, content_w, box_h, fill=1, stroke=1)
            c.restoreState()
            c.setFillColor(colors.HexColor("#1E293B"))
            c.setFont(body_font, 11)
            ay = y - 2
            for al in ann_lines:
                c.drawString(left_x + 8, ay, al)
                ay -= 15
            y -= box_h + 6

        y -= 12

    takeaways = notebook.get("keyTakeaways", [])
    if takeaways:
        ensure_space(60)
        c.setStrokeColor(ink)
        c.setLineWidth(0.8)
        c.line(32 if is_cornell else left_x, y + 8, PAGE_W - right_margin, y + 8)
        y -= 12
        c.setFillColor(ink)
        c.setFont(bold_font, 15)
        c.drawString(left_x, y, "Key Takeaways")
        y -= 20
        c.setFont(body_font, 12.5)
        for tk in takeaways:
            for line in _wrap_text(c, f"*  {tk}", body_font, 12.5, content_w):
                ensure_space(19)
                c.drawString(left_x, y, line)
                y -= 18

    finish_page(page_num)
    return buf.getvalue()
