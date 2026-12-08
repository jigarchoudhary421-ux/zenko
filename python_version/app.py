"""FolioInk — Python (Streamlit) Edition.

Converts uploaded PDFs into handwritten-style study notes across 5 notebook layouts
(Cornell, College Ruled, Dot Grid, Graph, Blank) with 6 handwriting fonts, organized
folders (Firebase Firestore or local JSON), plain-language AI Tutor, and PDF export.
"""

from __future__ import annotations

import html
import re
import time
from typing import Any

import streamlit as st
from dotenv import load_dotenv

from gemini_service import convert_pdf_to_notes, explain_concept, rewrite_summary
from pdf_exporter import export_notebook_to_pdf_bytes
from storage_service import WorkspaceStore

load_dotenv()

st.set_page_config(
    page_title="FolioInk — PDF to Handwritten Notes (Python)",
    layout="wide",
    initial_sidebar_state="expanded",
)

# Load Google Fonts for handwriting preview + Fraunces / Plus Jakarta Sans UI
st.markdown(
    """
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Architects+Daughter&family=Caveat:wght@400;600;700&family=Fraunces:opsz,wght@9..144,600;9..144,700&family=IBM+Plex+Mono:wght@400;500&family=Indie+Flower&family=Kalam:wght@400;700&family=Patrick+Hand&family=Plus+Jakarta+Sans:wght@400;500;600;700&family=Shadows+Into+Light&display=swap" rel="stylesheet" />
    <style>
      .folio-sheet {
        border: 1px solid #cbd5e1;
        border-radius: 10px;
        padding: 32px 38px;
        box-shadow: 0 2px 10px rgba(15, 23, 42, 0.06);
        margin-top: 8px;
      }
      .folio-lined {
        background-image: repeating-linear-gradient(
          to bottom, transparent 0px, transparent 31px, rgba(148,163,184,0.32) 31px, rgba(148,163,184,0.32) 32px
        );
        padding-left: 64px;
        position: relative;
      }
      .folio-dotgrid {
        background-image: radial-gradient(rgba(100,116,139,0.38) 1.2px, transparent 1.2px);
        background-size: 22px 22px;
      }
      .folio-graph {
        background-image:
          linear-gradient(to right, rgba(148,163,184,0.24) 1px, transparent 1px),
          linear-gradient(to bottom, rgba(148,163,184,0.24) 1px, transparent 1px);
        background-size: 22px 22px;
      }
      .folio-cornell-row {
        display: grid;
        grid-template-columns: 210px 1fr;
        gap: 20px;
        border-bottom: 1px solid rgba(148,163,184,0.35);
        padding: 16px 0;
      }
      .folio-cornell-cue {
        border-right: 2px solid rgba(225,29,72,0.45);
        padding-right: 14px;
      }
      .folio-highlight {
        border: 1.5px dashed currentColor;
        background: rgba(255,255,255,0.55);
        border-radius: 6px;
        padding: 8px 14px;
        margin: 8px 0;
      }
      .folio-note-pin {
        background: rgba(254, 243, 199, 0.75);
        border: 1px solid rgba(217, 119, 6, 0.55);
        color: #1e293b;
        border-radius: 6px;
        padding: 6px 12px;
        margin-top: 8px;
      }
    </style>
    """,
    unsafe_allow_html=True,
)

LAYOUT_LABELS = {
    "cornell": "Cornell Notes",
    "lined": "College Ruled",
    "dotgrid": "Dot Grid",
    "graph": "Graph Grid",
    "blank": "Blank Vellum",
}

INK_HEX = {
    "fountain-blue": ("Fountain Blue", "#1E3A8A"),
    "graphite": ("Graphite", "#1E293B"),
    "sepia": ("Sepia Nib", "#78350F"),
    "forest": ("Forest Ink", "#14532D"),
}

PAPER_BG = {
    "ivory": ("Crisp Ivory", "#FFFDF9"),
    "cream": ("Warm Vellum", "#FAF5E8"),
    "legal-yellow": ("Legal Pad", "#FEF9C3"),
    "blueprint": ("Ice Blueprint", "#EFF6FF"),
}

FONT_OPTIONS = {
    "caveat": ("Caveat (Cursive)", "'Caveat', cursive", 23, 30),
    "kalam": ("Kalam (Ballpoint)", "'Kalam', cursive", 18, 24),
    "patrick-hand": ("Patrick Hand (Marker)", "'Patrick Hand', cursive", 20, 26),
    "indie-flower": ("Indie Flower (Journal)", "'Indie Flower', cursive", 19, 25),
    "shadows-into-light": ("Shadows (Tall Print)", "'Shadows Into Light', cursive", 20, 26),
    "architects-daughter": ("Architects (Drafting)", "'Architects Daughter', cursive", 18, 23),
}


def get_store() -> WorkspaceStore:
    if "store" not in st.session_state:
        st.session_state.store = WorkspaceStore()
    return st.session_state.store


def render_notebook_html(notebook: dict[str, Any]) -> str:
    layout = notebook.get("layout", "cornell")
    _, ink_color = INK_HEX.get(notebook.get("inkStyle", "fountain-blue"), INK_HEX["fountain-blue"])
    _, paper_color = PAPER_BG.get(notebook.get("paperTone", "ivory"), PAPER_BG["ivory"])
    _, font_css, body_px, head_px = FONT_OPTIONS.get(
        notebook.get("fontStyle", "caveat"), FONT_OPTIONS["caveat"]
    )

    pattern_class = {
        "lined": "folio-lined",
        "dotgrid": "folio-dotgrid",
        "graph": "folio-graph",
        "cornell": "folio-lined",
    }.get(layout, "")

    title = html.escape(str(notebook.get("title", "Untitled Notes")))
    source_file = html.escape(str(notebook.get("sourceFileName", "document.pdf")))
    page_count = int(notebook.get("pageCount", 1))
    summary = html.escape(str(notebook.get("plainEnglishSummary", "")))
    annotations = notebook.get("annotations", [])

    parts: list[str] = [
        f'<div class="folio-sheet {pattern_class}" style="background-color:{paper_color}; color:{ink_color}; font-family:{font_css};">',
        f'<div style="border-bottom:2px solid rgba(30,58,138,0.3); padding-bottom:12px; margin-bottom:14px;">',
        f'<div style="display:flex; justify-content:space-between; align-items:baseline; gap:12px; flex-wrap:wrap;">',
        f'<h2 style="margin:0; font-size:{head_px + 8}px; font-family:{font_css}; color:{ink_color};">{title}</h2>',
        f'<span style="font-family:\'IBM Plex Mono\',monospace; font-size:12px; color:#64748b;">{source_file} · {page_count} pg</span>',
        "</div>",
        f'<p style="margin:6px 0 0 0; font-size:{body_px}px; line-height:32px; opacity:0.88;">Big Idea: {summary}</p>',
        "</div>",
    ]

    for idx, sec in enumerate(notebook.get("sections", []), start=1):
        sec_id = sec.get("id", f"sec_{idx}")
        heading = html.escape(str(sec.get("heading", "")))
        cue = html.escape(str(sec.get("cue", "Key Idea")))
        bullets_html = "".join(
            f'<li style="font-size:{body_px}px; line-height:32px;">{html.escape(str(b))}</li>'
            for b in sec.get("bullets", [])
        )
        highlight = sec.get("highlight")
        highlight_html = (
            f'<div class="folio-highlight" style="font-size:{body_px}px; line-height:30px; font-weight:600;">Key Rule: {html.escape(str(highlight))}</div>'
            if highlight
            else ""
        )
        diagram = sec.get("diagramNote") or sec.get("diagram_note")
        diagram_html = (
            f'<div style="font-family:\'IBM Plex Mono\',monospace; font-size:12px; background:rgba(255,255,255,0.45); border:1px solid rgba(100,116,139,0.3); display:inline-block; padding:4px 10px; border-radius:4px; margin-top:4px;">{html.escape(str(diagram))}</div>'
            if diagram
            else ""
        )
        notes_html = "".join(
            f'<div class="folio-note-pin" style="font-size:{max(16, body_px - 3)}px; line-height:24px;">'
            f'{"AI Note: " if a.get("kind") == "ai-pin" else "Note: "}{html.escape(str(a.get("text", "")))}</div>'
            for a in annotations
            if a.get("sectionId") == sec_id
        )

        body_block = (
            f'<h3 style="margin:0 0 4px 0; font-size:{head_px}px; font-family:{font_css}; color:{ink_color}; text-decoration:underline; text-decoration-style:wavy; text-underline-offset:4px;">{idx}. {heading}</h3>'
            f'<ul style="margin:4px 0 8px 0; padding-left:20px;">{bullets_html}</ul>'
            f"{highlight_html}{diagram_html}"
        )

        if layout == "cornell":
            parts.append(
                f'<div class="folio-cornell-row">'
                f'<div class="folio-cornell-cue">'
                f'<div style="font-family:\'IBM Plex Mono\',monospace; font-size:11px; color:#64748b;">CUE 0{idx}</div>'
                f'<div style="font-size:{body_px}px; line-height:28px; font-weight:600; margin-top:4px;">{cue}</div>'
                f"{notes_html}</div>"
                f"<div>{body_block}</div></div>"
            )
        else:
            parts.append(f'<div style="margin-bottom:24px;">{body_block}{notes_html}</div>')

    takeaways = notebook.get("keyTakeaways", [])
    if takeaways:
        tk_html = "".join(
            f'<li style="font-size:{body_px}px; line-height:30px;">✓ {html.escape(str(t))}</li>'
            for t in takeaways
        )
        parts.append(
            f'<div style="border-top:2px solid rgba(30,58,138,0.25); padding-top:14px; margin-top:18px;">'
            f'<div style="font-family:\'IBM Plex Mono\',monospace; font-size:11px; color:#64748b; margin-bottom:4px;">KEY TAKEAWAYS</div>'
            f'<ul style="list-style:none; padding-left:0; margin:0;">{tk_html}</ul></div>'
        )

    parts.append("</div>")
    return "".join(parts)


def main() -> None:
    store = get_store()
    folders = store.list_folders()
    notebooks = store.list_notebooks()

    if "view" not in st.session_state:
        st.session_state.view = "upload"
    if "selected_folder" not in st.session_state:
        st.session_state.selected_folder = "all"
    if "selected_notebook_id" not in st.session_state:
        st.session_state.selected_notebook_id = notebooks[0]["id"] if notebooks else None

    # ---------------- Sidebar ----------------
    with st.sidebar:
        st.title("FolioInk")
        st.caption(
            "Cloud synced (Firestore)"
            if store.mode == "firestore"
            else "Local JSON storage"
        )

        if st.button("+ Convert New PDF", use_container_width=True, type="primary"):
            st.session_state.view = "upload"

        search = st.text_input("Search notes or PDFs", placeholder="Search...")

        st.divider()
        st.subheader("Folders")
        folder_options = {"all": f"All Notebooks ({len(notebooks)})", "root": "Unfiled Inbox"}
        for f in folders:
            count = sum(1 for n in notebooks if n.get("folderId") == f["id"])
            folder_options[f["id"]] = f"{f['name']} ({count})"

        chosen_folder = st.radio(
            "Active Folder",
            options=list(folder_options.keys()),
            format_func=lambda fid: folder_options[fid],
            index=list(folder_options.keys()).index(st.session_state.selected_folder)
            if st.session_state.selected_folder in folder_options
            else 0,
            label_visibility="collapsed",
        )
        st.session_state.selected_folder = chosen_folder

        with st.expander("New Folder"):
            new_folder_name = st.text_input("Folder name", key="new_fld_name")
            if st.button("Create Folder", use_container_width=True):
                if new_folder_name.strip():
                    created = store.create_folder(new_folder_name.strip())
                    st.session_state.selected_folder = created["id"]
                    st.rerun()

        if chosen_folder not in ("all", "root"):
            if st.button("Delete Selected Folder", use_container_width=True):
                store.delete_folder(chosen_folder)
                st.session_state.selected_folder = "all"
                st.rerun()

        st.divider()
        st.subheader("Notebooks")
        q = search.strip().lower()
        visible_nbs = [
            nb
            for nb in notebooks
            if (chosen_folder == "all" or nb.get("folderId") == chosen_folder)
            and (
                not q
                or q in str(nb.get("title", "")).lower()
                or q in str(nb.get("sourceFileName", "")).lower()
            )
        ]

        if not visible_nbs:
            st.caption("No notebooks yet in this folder.")
        for nb in visible_nbs:
            if st.button(
                f"{nb['title'][:34]}",
                key=f"open_{nb['id']}",
                use_container_width=True,
            ):
                st.session_state.selected_notebook_id = nb["id"]
                st.session_state.view = "notebook"
                st.rerun()

    # ---------------- Main Workspace ----------------
    if st.session_state.view == "upload" or not st.session_state.selected_notebook_id:
        st.header("Turn any PDF into handwritten study notes")
        st.write(
            "Upload lecture slides, research papers, or textbook chapters. FolioInk extracts key ideas into authentic handwritten layouts and explains complex concepts in plain language."
        )

        uploaded = st.file_uploader("Upload a PDF file", type=["pdf"])
        c1, c2, c3 = st.columns(3)
        with c1:
            layout_choice = st.selectbox(
                "Notebook Layout",
                options=list(LAYOUT_LABELS.keys()),
                format_func=lambda k: LAYOUT_LABELS[k],
            )
        with c2:
            save_folder_map = {"root": "Unfiled Inbox", **{f["id"]: f["name"] for f in folders}}
            target_folder = st.selectbox(
                "Save into Folder",
                options=list(save_folder_map.keys()),
                format_func=lambda k: save_folder_map[k],
            )
        with c3:
            difficulty = st.selectbox(
                "AI Explanation Style",
                options=["everyday", "student", "detailed"],
                index=1,
                format_func=lambda k: {
                    "everyday": "Plain & Easy",
                    "student": "Balanced",
                    "detailed": "Detailed",
                }[k],
            )

        if st.button(
            "Convert to Handwritten Notes",
            type="primary",
            disabled=uploaded is None,
        ):
            assert uploaded is not None
            with st.spinner("Converting PDF with Gemini..."):
                try:
                    result = convert_pdf_to_notes(
                        file_name=uploaded.name,
                        pdf_bytes=uploaded.getvalue(),
                        difficulty_level=difficulty,
                    )
                    created_nb = store.create_notebook(
                        {
                            "folderId": target_folder,
                            "title": result.title,
                            "sourceFileName": uploaded.name,
                            "pageCount": result.estimated_page_count,
                            "layout": layout_choice,
                            "inkStyle": "fountain-blue",
                            "paperTone": "ivory",
                            "fontStyle": "caveat",
                            "summary": result.summary,
                            "plainEnglishSummary": result.plain_english_summary,
                            "keyTakeaways": result.key_takeaways,
                            "sections": [
                                {
                                    "id": s.id,
                                    "heading": s.heading,
                                    "cue": s.cue,
                                    "bullets": s.bullets,
                                    "highlight": s.highlight,
                                    "diagramNote": s.diagram_note,
                                }
                                for s in result.sections
                            ],
                            "concepts": [
                                {
                                    "id": c.id,
                                    "term": c.term,
                                    "technicalDefinition": c.technical_definition,
                                    "plainExplanation": c.plain_explanation,
                                    "everydayAnalogy": c.everyday_analogy,
                                }
                                for c in result.concepts
                            ],
                            "annotations": [],
                        }
                    )
                    st.session_state.selected_notebook_id = created_nb["id"]
                    st.session_state.view = "notebook"
                    st.rerun()
                except Exception as exc:
                    st.error(f"Conversion failed: {exc}")
        return

    # Active notebook view
    active = next(
        (n for n in notebooks if n["id"] == st.session_state.selected_notebook_id),
        None,
    )
    if not active:
        st.session_state.view = "upload"
        st.rerun()
        return

    col_canvas, col_tutor = st.columns([2.2, 1], gap="large")

    with col_canvas:
        t1, t2, t3, t4, t5 = st.columns([1.2, 1, 1, 1.3, 1])
        with t1:
            new_layout = st.selectbox(
                "Layout",
                options=list(LAYOUT_LABELS.keys()),
                index=list(LAYOUT_LABELS.keys()).index(active.get("layout", "cornell")),
                format_func=lambda k: LAYOUT_LABELS[k],
            )
        with t2:
            new_ink = st.selectbox(
                "Ink",
                options=list(INK_HEX.keys()),
                index=list(INK_HEX.keys()).index(active.get("inkStyle", "fountain-blue")),
                format_func=lambda k: INK_HEX[k][0],
            )
        with t3:
            new_paper = st.selectbox(
                "Paper",
                options=list(PAPER_BG.keys()),
                index=list(PAPER_BG.keys()).index(active.get("paperTone", "ivory")),
                format_func=lambda k: PAPER_BG[k][0],
            )
        with t4:
            new_font = st.selectbox(
                "Font",
                options=list(FONT_OPTIONS.keys()),
                index=list(FONT_OPTIONS.keys()).index(active.get("fontStyle", "caveat")),
                format_func=lambda k: FONT_OPTIONS[k][0],
            )
        with t5:
            st.write("")
            pdf_bytes = export_notebook_to_pdf_bytes(active)
            safe_slug = re.sub(r"[^a-z0-9]+", "_", active["title"].lower()).strip("_") or "notes"
            st.download_button(
                "Export PDF",
                data=pdf_bytes,
                file_name=f"{safe_slug[:60]}_handwritten.pdf",
                mime="application/pdf",
                use_container_width=True,
            )

        if (
            new_layout != active.get("layout")
            or new_ink != active.get("inkStyle")
            or new_paper != active.get("paperTone")
            or new_font != active.get("fontStyle")
        ):
            store.update_notebook(
                active["id"],
                {
                    "layout": new_layout,
                    "inkStyle": new_ink,
                    "paperTone": new_paper,
                    "fontStyle": new_font,
                },
            )
            st.rerun()

        st.markdown(render_notebook_html(active), unsafe_allow_html=True)

        with st.expander("Add Handwritten Margin Note or Organize"):
            sec_map = {s["id"]: f"{i}. {s['heading']}" for i, s in enumerate(active.get("sections", []), 1)}
            if sec_map:
                target_sec = st.selectbox("Section", list(sec_map.keys()), format_func=lambda k: sec_map[k])
                note_text = st.text_input("Margin note text")
                if st.button("Write on Page") and note_text.strip():
                    anns = list(active.get("annotations", []))
                    anns.append(
                        {
                            "id": f"ann_{int(time.time() * 1000)}",
                            "sectionId": target_sec,
                            "text": note_text.strip()[:400],
                            "kind": "margin",
                        }
                    )
                    store.update_notebook(active["id"], {"annotations": anns[:50]})
                    st.rerun()

            move_map = {"root": "Unfiled Inbox", **{f["id"]: f["name"] for f in folders}}
            current_fld = active.get("folderId", "root")
            moved_fld = st.selectbox(
                "Move to Folder",
                list(move_map.keys()),
                index=list(move_map.keys()).index(current_fld) if current_fld in move_map else 0,
                format_func=lambda k: move_map[k],
            )
            if moved_fld != current_fld:
                store.update_notebook(active["id"], {"folderId": moved_fld})
                st.rerun()

            if st.button("Delete Notebook", type="secondary"):
                store.delete_notebook(active["id"])
                st.session_state.selected_notebook_id = None
                st.session_state.view = "upload"
                st.rerun()

    with col_tutor:
        st.subheader("AI Study Companion")
        tab_sum, tab_con, tab_ask = st.tabs(
            ["Summary", f"Concepts ({len(active.get('concepts', []))})", "Explain"]
        )

        with tab_sum:
            reading_mode = st.radio(
                "Reading Level",
                ["Plain English", "Academic"],
                horizontal=True,
            )
            st.info(
                active.get("plainEnglishSummary", "")
                if reading_mode == "Plain English"
                else active.get("summary", "")
            )
            st.caption("Rewrite Summary Tone")
            b1, b2, b3 = st.columns(3)
            for col_btn, tone, label in [
                (b1, "eli12", "ELI12"),
                (b2, "executive", "Key Brief"),
                (b3, "flashcards", "Q&A Recall"),
            ]:
                with col_btn:
                    if st.button(label, use_container_width=True):
                        with st.spinner("Rewriting..."):
                            sec_txt = "\n".join(
                                f"{s['heading']}: {' '.join(s.get('bullets', []))}"
                                for s in active.get("sections", [])
                            )
                            rewritten = rewrite_summary(active["title"], sec_txt, tone=tone)
                            store.update_notebook(
                                active["id"],
                                {
                                    "plainEnglishSummary": rewritten.plain_english_summary,
                                    "keyTakeaways": rewritten.key_takeaways,
                                },
                            )
                            st.rerun()

        with tab_con:
            for concept in active.get("concepts", []):
                with st.expander(concept.get("term", "Concept")):
                    st.markdown(f"**Plain Language:** {concept.get('plainExplanation', '')}")
                    st.markdown(f"**Analogy:** {concept.get('everydayAnalogy', '')}")
                    if concept.get("technicalDefinition"):
                        st.caption(f"Technical: {concept['technicalDefinition']}")
                    if st.button("Pin to Margin", key=f"pin_{concept['id']}"):
                        first_sec = active["sections"][0]["id"] if active.get("sections") else "sec_1"
                        anns = list(active.get("annotations", []))
                        anns.append(
                            {
                                "id": f"ann_{int(time.time() * 1000)}",
                                "sectionId": first_sec,
                                "text": f"{concept['term']}: {concept['plainExplanation']}"[:400],
                                "kind": "ai-pin",
                            }
                        )
                        store.update_notebook(active["id"], {"annotations": anns[:50]})
                        st.rerun()

        with tab_ask:
            question = st.text_area("What concept feels confusing?", height=90)
            exp_mode = st.selectbox(
                "Style",
                ["plain", "analogy", "breakdown"],
                format_func=lambda k: {
                    "plain": "Plain English",
                    "analogy": "Everyday Analogy",
                    "breakdown": "Step-by-Step",
                }[k],
            )
            if st.button("Explain in Plain Language", type="primary", use_container_width=True):
                if question.strip():
                    with st.spinner("Explaining..."):
                        try:
                            ans = explain_concept(
                                notebook_title=active["title"],
                                summary=active.get("summary", ""),
                                question_or_concept=question.strip(),
                                mode=exp_mode,
                            )
                            st.session_state.last_explain = ans.model_dump()
                        except Exception as exc:
                            st.error(str(exc))

            last = st.session_state.get("last_explain")
            if last:
                st.markdown(f"#### {last['heading']}")
                st.write(last["plain_explanation"])
                if last.get("analogy"):
                    st.markdown(f"**Analogy:** {last['analogy']}")
                if last.get("step_by_step"):
                    st.markdown("**Step-by-Step:**")
                    for idx, step in enumerate(last["step_by_step"], 1):
                        st.write(f"{idx}. {step}")
                if last.get("margin_note") and st.button("Pin Explanation to Page"):
                    first_sec = active["sections"][0]["id"] if active.get("sections") else "sec_1"
                    anns = list(active.get("annotations", []))
                    anns.append(
                        {
                            "id": f"ann_{int(time.time() * 1000)}",
                            "sectionId": first_sec,
                            "text": str(last["margin_note"])[:400],
                            "kind": "ai-pin",
                        }
                    )
                    store.update_notebook(active["id"], {"annotations": anns[:50]})
                    st.rerun()


if __name__ == "__main__":
    main()
