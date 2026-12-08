import React, { useState } from 'react';
import {
  Download,
  Folder,
  Lightbulb,
  Loader2,
  MessageSquarePlus,
  PanelRightClose,
  PanelRightOpen,
  Trash2,
} from 'lucide-react';
import {
  FolderItem,
  HandwritingFont,
  InkStyle,
  MarginAnnotation,
  NotebookDoc,
  NotebookLayout,
  PaperTone,
} from '../types/notebook';
import { exportNotebookToPdf } from '../utils/exportPdf';

interface NotebookCanvasProps {
  notebook: NotebookDoc;
  folders: FolderItem[];
  isTutorOpen: boolean;
  onToggleTutor: () => void;
  onUpdateStyle: (style: {
    layout?: NotebookLayout;
    inkStyle?: InkStyle;
    paperTone?: PaperTone;
    fontStyle?: HandwritingFont;
  }) => Promise<void>;
  onMoveOrRename: (updates: { title?: string; folderId?: string }) => Promise<void>;
  onAddAnnotation: (sectionId: string, text: string, kind: MarginAnnotation['kind']) => Promise<void>;
  onRemoveAnnotation: (annotationId: string) => Promise<void>;
  onExplainSection: (heading: string, content: string) => void;
}

const LAYOUT_TABS: { id: NotebookLayout; label: string }[] = [
  { id: 'cornell', label: 'Cornell' },
  { id: 'lined', label: 'College Ruled' },
  { id: 'dotgrid', label: 'Dot Grid' },
  { id: 'graph', label: 'Graph' },
  { id: 'blank', label: 'Blank' },
];

const INK_STYLES: { id: InkStyle; label: string; colorClass: string; hex: string }[] = [
  { id: 'fountain-blue', label: 'Fountain Blue', colorClass: 'text-[#1E3A8A]', hex: '#1E3A8A' },
  { id: 'graphite', label: 'Graphite', colorClass: 'text-[#1E293B]', hex: '#1E293B' },
  { id: 'sepia', label: 'Sepia Nib', colorClass: 'text-[#78350F]', hex: '#78350F' },
  { id: 'forest', label: 'Forest Ink', colorClass: 'text-[#14532D]', hex: '#14532D' },
];

const PAPER_TONES: {
  id: PaperTone;
  label: string;
  bgClass: string;
  swatchHex: string;
  ruleColor: string;
  dotColor: string;
  gridColor: string;
}[] = [
  {
    id: 'ivory',
    label: 'Crisp Ivory',
    bgClass: 'bg-[#FFFDF9]',
    swatchHex: '#FFFDF9',
    ruleColor: 'rgba(148, 163, 184, 0.30)',
    dotColor: 'rgba(100, 116, 139, 0.35)',
    gridColor: 'rgba(148, 163, 184, 0.22)',
  },
  {
    id: 'cream',
    label: 'Warm Vellum',
    bgClass: 'bg-[#FAF5E8]',
    swatchHex: '#FAF5E8',
    ruleColor: 'rgba(180, 155, 110, 0.28)',
    dotColor: 'rgba(140, 115, 75, 0.35)',
    gridColor: 'rgba(180, 155, 110, 0.22)',
  },
  {
    id: 'legal-yellow',
    label: 'Legal Pad',
    bgClass: 'bg-[#FEF9C3]',
    swatchHex: '#FEF9C3',
    ruleColor: 'rgba(161, 138, 52, 0.28)',
    dotColor: 'rgba(133, 112, 36, 0.36)',
    gridColor: 'rgba(161, 138, 52, 0.24)',
  },
  {
    id: 'blueprint',
    label: 'Ice Blueprint',
    bgClass: 'bg-[#EFF6FF]',
    swatchHex: '#EFF6FF',
    ruleColor: 'rgba(59, 130, 246, 0.22)',
    dotColor: 'rgba(37, 99, 235, 0.30)',
    gridColor: 'rgba(59, 130, 246, 0.18)',
  },
];

function HandUnderline({ strokeHex }: { strokeHex: string }) {
  return (
    <svg
      viewBox="0 0 220 8"
      preserveAspectRatio="none"
      className="w-44 h-2 mt-0.5 opacity-65"
      aria-hidden="true"
    >
      <path
        d="M 2 5 Q 55 1, 110 4.5 T 218 3.5"
        fill="none"
        stroke={strokeHex}
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

const HANDWRITING_FONTS: {
  id: HandwritingFont;
  label: string;
  cssClass: string;
  bodySize: string;
  headingSize: string;
}[] = [
  {
    id: 'caveat',
    label: 'Caveat (Cursive)',
    cssClass: 'font-hand-caveat',
    bodySize: 'text-[22px] leading-[32px]',
    headingSize: 'text-[28px] leading-[34px]',
  },
  {
    id: 'kalam',
    label: 'Kalam (Ballpoint)',
    cssClass: 'font-hand-kalam',
    bodySize: 'text-[17px] leading-[32px]',
    headingSize: 'text-[22px] leading-[32px]',
  },
  {
    id: 'patrick-hand',
    label: 'Patrick Hand (Marker)',
    cssClass: 'font-hand-patrick',
    bodySize: 'text-[20px] leading-[32px]',
    headingSize: 'text-[25px] leading-[34px]',
  },
  {
    id: 'indie-flower',
    label: 'Indie Flower (Journal)',
    cssClass: 'font-hand-indie',
    bodySize: 'text-[18px] leading-[32px]',
    headingSize: 'text-[23px] leading-[32px]',
  },
  {
    id: 'shadows-into-light',
    label: 'Shadows (Tall Print)',
    cssClass: 'font-hand-shadows',
    bodySize: 'text-[20px] leading-[32px]',
    headingSize: 'text-[25px] leading-[34px]',
  },
  {
    id: 'architects-daughter',
    label: 'Architects (Drafting)',
    cssClass: 'font-hand-architects',
    bodySize: 'text-[17px] leading-[32px]',
    headingSize: 'text-[22px] leading-[32px]',
  },
];

export const NotebookCanvas: React.FC<NotebookCanvasProps> = ({
  notebook,
  folders,
  isTutorOpen,
  onToggleTutor,
  onUpdateStyle,
  onMoveOrRename,
  onAddAnnotation,
  onRemoveAnnotation,
  onExplainSection,
}) => {
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(notebook.title);
  const [annotatingSectionId, setAnnotatingSectionId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const ink = INK_STYLES.find((i) => i.id === notebook.inkStyle) ?? INK_STYLES[0];
  const paper = PAPER_TONES.find((p) => p.id === notebook.paperTone) ?? PAPER_TONES[0];
  const activeFont =
    HANDWRITING_FONTS.find((f) => f.id === notebook.fontStyle) ?? HANDWRITING_FONTS[0];
  const handFontClass = activeFont.cssClass;
  const handBodySize = activeFont.bodySize;
  const handHeadingSize = activeFont.headingSize;

  const handleExportPdf = async () => {
    setIsExporting(true);
    setExportError(null);
    try {
      await exportNotebookToPdf(notebook);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Unable to export PDF.');
    } finally {
      setIsExporting(false);
    }
  };

  const paperPatternClass =
    notebook.layout === 'lined'
      ? 'paper-lined'
      : notebook.layout === 'dotgrid'
        ? 'paper-dotgrid'
        : notebook.layout === 'graph'
          ? 'paper-graph'
          : notebook.layout === 'cornell'
            ? 'paper-cornell-lines'
            : '';

  const cssVars = {
    '--rule-color': paper.ruleColor,
    '--dot-color': paper.dotColor,
    '--grid-color': paper.gridColor,
  } as React.CSSProperties;

  const handleSaveTitle = async () => {
    setEditingTitle(false);
    const trimmed = titleDraft.trim();
    if (trimmed && trimmed !== notebook.title) {
      await onMoveOrRename({ title: trimmed });
    } else {
      setTitleDraft(notebook.title);
    }
  };

  const handleSaveMarginNote = async (e: React.FormEvent, sectionId: string) => {
    e.preventDefault();
    if (!noteDraft.trim()) return;
    await onAddAnnotation(sectionId, noteDraft.trim(), 'margin');
    setNoteDraft('');
    setAnnotatingSectionId(null);
  };

  const annotationsForSection = (sectionId: string) =>
    notebook.annotations.filter((a) => a.sectionId === sectionId);

  const renderSectionActions = (secId: string, heading: string, bullets: string[]) => (
    <div className="no-print flex items-center gap-2 opacity-80 group-hover/sec:opacity-100 transition-opacity mt-1">
      <button
        type="button"
        onClick={() => onExplainSection(heading, bullets.join(' '))}
        className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-sans font-medium text-blue-700 bg-white/85 hover:bg-blue-50 border border-blue-200 rounded transition-colors whitespace-nowrap"
      >
        <Lightbulb className="w-3 h-3" />
        <span>Explain simply</span>
      </button>
      <button
        type="button"
        onClick={() => {
          setAnnotatingSectionId(annotatingSectionId === secId ? null : secId);
          setNoteDraft('');
        }}
        className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-sans font-medium text-slate-700 bg-white/85 hover:bg-slate-100 border border-slate-200 rounded transition-colors whitespace-nowrap"
      >
        <MessageSquarePlus className="w-3 h-3" />
        <span>Margin note</span>
      </button>
    </div>
  );

  const renderAnnotationForm = (sectionId: string) => {
    if (annotatingSectionId !== sectionId) return null;
    return (
      <form
        onSubmit={(e) => handleSaveMarginNote(e, sectionId)}
        className="no-print mt-2 p-2.5 bg-white/95 border border-slate-300 rounded-lg space-y-2 font-sans"
      >
        <textarea
          rows={2}
          value={noteDraft}
          onChange={(e) => setNoteDraft(e.target.value)}
          placeholder="Write a personal handwritten margin note..."
          autoFocus
          className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded focus:outline-none focus:border-blue-600 resize-none"
        />
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setAnnotatingSectionId(null)}
            className="px-2.5 py-1 text-xs text-slate-600 hover:text-slate-900"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-3 py-1 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded"
          >
            Write on Page
          </button>
        </div>
      </form>
    );
  };

  const renderPinnedAnnotations = (sectionId: string) => {
    const list = annotationsForSection(sectionId);
    if (list.length === 0) return null;
    return (
      <div className="mt-2 space-y-1.5">
        {list.map((ann) => (
          <div
            key={ann.id}
            className="group/ann relative px-3 py-1.5 rounded border border-amber-300/80 bg-amber-100/55 text-slate-800"
          >
            <div className="flex items-start justify-between gap-2">
              <p className={`${handFontClass} text-[18px] leading-[24px]`}>
                {ann.kind === 'ai-pin' ? 'AI Note: ' : 'Note: '}
                {ann.text}
              </p>
              <button
                type="button"
                onClick={() => onRemoveAnnotation(ann.id)}
                title="Remove note"
                className="no-print opacity-0 group-hover/ann:opacity-100 p-0.5 text-slate-500 hover:text-rose-600 shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-[#F2F4F7]">
      {/* Workspace Notebook Toolbar */}
      <div className="no-print bg-white border-b border-slate-200 px-5 py-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            {editingTitle ? (
              <input
                type="text"
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={handleSaveTitle}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSaveTitle();
                }}
                autoFocus
                className="font-display text-lg font-semibold text-slate-900 bg-slate-50 border border-blue-500 rounded px-2 py-0.5 outline-none min-w-[200px]"
              />
            ) : (
              <button
                type="button"
                onClick={() => {
                  setTitleDraft(notebook.title);
                  setEditingTitle(true);
                }}
                title="Click to rename notebook"
                className="font-display text-lg font-semibold text-slate-900 hover:text-blue-700 truncate text-left"
              >
                {notebook.title}
              </button>
            )}

            <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
              /
            </span>

            <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-600 shrink-0">
              <Folder className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={notebook.folderId}
                onChange={(e) => onMoveOrRename({ folderId: e.target.value })}
                aria-label="Move notebook to folder"
                className="bg-transparent text-xs font-medium text-slate-700 hover:text-slate-900 focus:outline-none cursor-pointer"
              >
                <option value="root">Unfiled Inbox</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isExporting}
              onClick={handleExportPdf}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
            >
              {isExporting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Exporting...</span>
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5" />
                  <span>Export PDF</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onToggleTutor}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap"
            >
              {isTutorOpen ? (
                <PanelRightClose className="w-3.5 h-3.5" />
              ) : (
                <PanelRightOpen className="w-3.5 h-3.5" />
              )}
              <span>{isTutorOpen ? 'Hide AI Tutor' : 'AI Tutor'}</span>
            </button>
          </div>
        </div>

        {/* Layout, Ink, Paper & Font Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {LAYOUT_TABS.map((tab) => {
              const active = notebook.layout === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onUpdateStyle({ layout: tab.id })}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs">
            {/* Ink color */}
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500">Ink:</span>
              {INK_STYLES.map((style) => (
                <button
                  key={style.id}
                  type="button"
                  title={style.label}
                  onClick={() => onUpdateStyle({ inkStyle: style.id })}
                  className={`w-4 h-4 rounded-full transition-transform ${
                    notebook.inkStyle === style.id
                      ? 'ring-2 ring-offset-1 ring-slate-900 scale-110'
                      : 'opacity-70 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: style.hex }}
                />
              ))}
            </div>

            {/* Paper tone */}
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500">Paper:</span>
              {PAPER_TONES.map((tone) => (
                <button
                  key={tone.id}
                  type="button"
                  title={tone.label}
                  onClick={() => onUpdateStyle({ paperTone: tone.id })}
                  className={`w-4 h-4 rounded border border-slate-300 transition-transform ${
                    notebook.paperTone === tone.id
                      ? 'ring-2 ring-offset-1 ring-blue-700 scale-110'
                      : 'opacity-80 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: tone.swatchHex }}
                />
              ))}
            </div>

            {/* Pen Font */}
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500">Font:</span>
              <select
                value={notebook.fontStyle}
                onChange={(e) =>
                  onUpdateStyle({ fontStyle: e.target.value as HandwritingFont })
                }
                aria-label="Handwriting font"
                className="px-2.5 py-1 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200/70 border border-slate-200 rounded-md focus:outline-none focus:border-blue-600 cursor-pointer"
              >
                {HANDWRITING_FONTS.map((font) => (
                  <option key={font.id} value={font.id}>
                    {font.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
        {exportError && (
          <p className="text-xs text-rose-700 pt-1">{exportError}</p>
        )}
      </div>

      {/* Notebook Sheet Viewport */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-8">
        <article
          style={cssVars}
          className={`print-canvas-only relative max-w-[900px] mx-auto rounded-lg border border-slate-300/90 shadow-sm overflow-hidden ${paper.bgClass} ${ink.colorClass}`}
        >
          {/* Binder Punch Holes on College Ruled Layout */}
          {notebook.layout === 'lined' && (
            <>
              <div
                aria-hidden="true"
                className="hidden sm:block absolute top-0 bottom-0 left-14 w-[2px] bg-rose-400/55 pointer-events-none z-10"
              />
              <div
                aria-hidden="true"
                className="hidden sm:flex flex-col justify-between absolute top-24 bottom-24 left-3.5 pointer-events-none z-10"
              >
                {[0, 1, 2].map((hole) => (
                  <div
                    key={hole}
                    className="w-4 h-4 rounded-full bg-[#E5E7EB] border border-slate-300/80 shadow-inner"
                  />
                ))}
              </div>
            </>
          )}

          {/* CORNELL LAYOUT */}
          {notebook.layout === 'cornell' ? (
            <div>
              {/* Cornell Header */}
              <header className="px-6 sm:px-8 pt-7 pb-4 border-b-2 border-blue-800/35">
                <div className="flex flex-wrap items-baseline justify-between gap-4">
                  <h2 className={`${handFontClass} text-3xl sm:text-4xl font-bold tracking-wide`}>
                    {notebook.title}
                  </h2>
                  <div className="text-xs font-mono-tabular text-slate-500">
                    {notebook.sourceFileName} · {notebook.pageCount} pg
                  </div>
                </div>
                <p className={`${handFontClass} text-lg opacity-80 mt-1`}>
                  Big Idea: {notebook.plainEnglishSummary}
                </p>
              </header>

              {/* Cornell Two-Column Body */}
              <div className={`${paperPatternClass} divide-y md:divide-y-0 md:divide-x-2 divide-rose-500/40`}>
                {notebook.sections.map((sec, idx) => (
                  <div
                    key={sec.id}
                    className="group/sec grid grid-cols-1 md:grid-cols-[235px_1fr] border-b border-slate-300/35 last:border-b-0"
                  >
                    {/* Cue Column */}
                    <div className="p-5 sm:p-6 md:border-r-2 md:border-rose-400/45 bg-black/[0.015] space-y-2">
                      <span className="text-[11px] font-mono-tabular uppercase tracking-wider text-slate-500 block">
                        Cue 0{idx + 1}
                      </span>
                      <p className={`${handFontClass} text-[22px] leading-[28px] font-semibold`}>
                        {sec.cue}
                      </p>
                      {renderSectionActions(sec.id, sec.heading, sec.bullets)}
                      {renderAnnotationForm(sec.id)}
                      {renderPinnedAnnotations(sec.id)}
                    </div>

                    {/* Main Notes Column */}
                    <div className="p-5 sm:p-6 space-y-3">
                      <div>
                        <h3 className={`${handFontClass} ${handHeadingSize} font-bold`}>
                          {idx + 1}. {sec.heading}
                        </h3>
                        <HandUnderline strokeHex={ink.hex} />
                      </div>

                      <ul className="space-y-1.5">
                        {sec.bullets.map((bullet, bIdx) => (
                          <li key={bIdx} className={`flex items-start gap-2.5 ${handFontClass} ${handBodySize}`}>
                            <span className="mt-0.5 select-none">•</span>
                            <span>{bullet}</span>
                          </li>
                        ))}
                      </ul>

                      {sec.highlight && (
                        <div className="mt-2 px-4 py-2 rounded border border-dashed border-current/45 bg-white/45">
                          <p className={`${handFontClass} ${handBodySize} font-semibold`}>
                            Key Rule: {sec.highlight}
                          </p>
                        </div>
                      )}

                      {sec.diagramNote && (
                        <div className="mt-2 px-3 py-1.5 rounded border border-current/25 bg-white/35 inline-block">
                          <p className="font-mono-tabular text-xs">{sec.diagramNote}</p>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Cornell Bottom Summary Band */}
              <footer className="px-6 sm:px-8 py-6 border-t-2 border-blue-800/35 bg-black/[0.02] space-y-2">
                <div className="text-xs font-mono-tabular uppercase tracking-wider text-slate-500">
                  Cornell Summary & Key Takeaways
                </div>
                <p className={`${handFontClass} ${handBodySize}`}>{notebook.plainEnglishSummary}</p>
                {notebook.keyTakeaways.length > 0 && (
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 pt-1">
                    {notebook.keyTakeaways.map((tk, i) => (
                      <li key={i} className={`${handFontClass} text-[20px] leading-[28px] flex gap-2`}>
                        <span>✓</span>
                        <span>{tk}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </footer>
            </div>
          ) : (
            /* LINED, DOT GRID, GRAPH & BLANK LAYOUTS */
            <div
              className={`${paperPatternClass} ${
                notebook.layout === 'lined' ? 'pl-6 sm:pl-20 pr-6 sm:pr-10' : 'px-6 sm:px-12'
              } py-8 space-y-8`}
            >
              {/* Notebook Sheet Header */}
              <header className="pb-4 border-b border-current/20 space-y-2">
                <div className="flex flex-wrap items-baseline justify-between gap-3">
                  <h2 className={`${handFontClass} text-3xl sm:text-4xl font-bold`}>
                    {notebook.title}
                  </h2>
                  <span className="text-xs font-mono-tabular text-slate-500">
                    {notebook.sourceFileName} · {notebook.pageCount} pg
                  </span>
                </div>
                <p className={`${handFontClass} ${handBodySize} opacity-85`}>
                  Summary: {notebook.plainEnglishSummary}
                </p>
              </header>

              {/* Sections */}
              <div className="space-y-8">
                {notebook.sections.map((sec, idx) => (
                  <section key={sec.id} className="group/sec space-y-2.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div>
                        <h3 className={`${handFontClass} ${handHeadingSize} font-bold`}>
                          {idx + 1}. {sec.heading}
                        </h3>
                        <HandUnderline strokeHex={ink.hex} />
                      </div>
                      {renderSectionActions(sec.id, sec.heading, sec.bullets)}
                    </div>

                    <ul className="space-y-1">
                      {sec.bullets.map((bullet, bIdx) => (
                        <li key={bIdx} className={`flex items-start gap-2.5 ${handFontClass} ${handBodySize}`}>
                          <span className="select-none">
                            {notebook.layout === 'dotgrid' ? '◦' : '•'}
                          </span>
                          <span>{bullet}</span>
                        </li>
                      ))}
                    </ul>

                    {sec.highlight && (
                      <div
                        className={`px-4 py-2 rounded ${
                          notebook.layout === 'graph'
                            ? 'border border-current/40 bg-white/60 font-mono-tabular text-sm'
                            : `border border-dashed border-current/45 bg-white/45 ${handFontClass} ${handBodySize} font-semibold`
                        }`}
                      >
                        ★ {sec.highlight}
                      </div>
                    )}

                    {sec.diagramNote && (
                      <div className="px-3 py-1.5 rounded border border-current/25 bg-white/40 inline-block">
                        <p className="font-mono-tabular text-xs">{sec.diagramNote}</p>
                      </div>
                    )}

                    {renderAnnotationForm(sec.id)}
                    {renderPinnedAnnotations(sec.id)}
                  </section>
                ))}
              </div>

              {/* Key Takeaways Footer */}
              {notebook.keyTakeaways.length > 0 && (
                <footer className="pt-5 border-t border-current/20 space-y-2">
                  <h4 className={`${handFontClass} text-2xl font-bold`}>Key Takeaways</h4>
                  <ul className="space-y-1">
                    {notebook.keyTakeaways.map((tk, i) => (
                      <li key={i} className={`${handFontClass} ${handBodySize} flex gap-2`}>
                        <span>→</span>
                        <span>{tk}</span>
                      </li>
                    ))}
                  </ul>
                </footer>
              )}
            </div>
          )}
        </article>
      </div>
    </div>
  );
};
