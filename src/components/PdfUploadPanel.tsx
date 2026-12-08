import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  FileUp,
  Folder,
  Loader2,
  PenTool,
} from 'lucide-react';
import { FolderItem, NotebookLayout } from '../types/notebook';
import { createSampleLecturePdfBase64 } from '../utils/samplePdf';

interface PdfUploadPanelProps {
  folders: FolderItem[];
  defaultFolderId: string;
  isConverting: boolean;
  conversionError: string | null;
  onConvertPdf: (params: {
    fileName: string;
    pdfBase64: string;
    folderId: string;
    layout: NotebookLayout;
    difficultyLevel: 'everyday' | 'student' | 'detailed';
  }) => Promise<void>;
}

const LAYOUT_OPTIONS: {
  id: NotebookLayout;
  label: string;
  subtitle: string;
}[] = [
  { id: 'cornell', label: 'Cornell Notes', subtitle: 'Cue margin + summary footer' },
  { id: 'lined', label: 'College Ruled', subtitle: 'Classic lined binder paper' },
  { id: 'dotgrid', label: 'Dot Grid', subtitle: 'Architectural bullet matrix' },
  { id: 'graph', label: 'Graph Grid', subtitle: 'Engineering square grid' },
  { id: 'blank', label: 'Blank Vellum', subtitle: 'Unruled archival sheet' },
];

function renderMiniLayoutSvg(layout: NotebookLayout) {
  if (layout === 'cornell') {
    return (
      <svg viewBox="0 0 64 48" className="w-full h-12 rounded border border-slate-200 bg-white">
        <line x1="0" y1="10" x2="64" y2="10" stroke="#CBD5E1" strokeWidth="1" />
        <line x1="20" y1="10" x2="20" y2="37" stroke="#DC2626" strokeWidth="1" strokeOpacity="0.5" />
        <line x1="0" y1="37" x2="64" y2="37" stroke="#CBD5E1" strokeWidth="1" />
        <line x1="25" y1="17" x2="58" y2="17" stroke="#E2E8F0" strokeWidth="1" />
        <line x1="25" y1="24" x2="58" y2="24" stroke="#E2E8F0" strokeWidth="1" />
        <line x1="25" y1="31" x2="58" y2="31" stroke="#E2E8F0" strokeWidth="1" />
      </svg>
    );
  }
  if (layout === 'lined') {
    return (
      <svg viewBox="0 0 64 48" className="w-full h-12 rounded border border-slate-200 bg-white">
        <line x1="12" y1="0" x2="12" y2="48" stroke="#DC2626" strokeWidth="1" strokeOpacity="0.45" />
        {[10, 18, 26, 34, 42].map((y) => (
          <line key={y} x1="0" y1={y} x2="64" y2={y} stroke="#CBD5E1" strokeWidth="1" />
        ))}
      </svg>
    );
  }
  if (layout === 'dotgrid') {
    return (
      <svg viewBox="0 0 64 48" className="w-full h-12 rounded border border-slate-200 bg-white">
        {[10, 20, 30, 40].map((y) =>
          [10, 20, 30, 40, 50].map((x) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="1" fill="#94A3B8" />
          ))
        )}
      </svg>
    );
  }
  if (layout === 'graph') {
    return (
      <svg viewBox="0 0 64 48" className="w-full h-12 rounded border border-slate-200 bg-white">
        {[12, 24, 36, 48].map((x) => (
          <line key={x} x1={x} y1="0" x2={x} y2="48" stroke="#CBD5E1" strokeWidth="0.75" />
        ))}
        {[12, 24, 36].map((y) => (
          <line key={y} x1="0" y1={y} x2="64" y2={y} stroke="#CBD5E1" strokeWidth="0.75" />
        ))}
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 64 48" className="w-full h-12 rounded border border-slate-200 bg-[#FAF7F0]">
      <rect x="8" y="10" width="28" height="2" rx="1" fill="#94A3B8" fillOpacity="0.35" />
      <rect x="8" y="18" width="42" height="2" rx="1" fill="#94A3B8" fillOpacity="0.25" />
      <rect x="8" y="26" width="36" height="2" rx="1" fill="#94A3B8" fillOpacity="0.25" />
    </svg>
  );
}

export const PdfUploadPanel: React.FC<PdfUploadPanelProps> = ({
  folders,
  defaultFolderId,
  isConverting,
  conversionError,
  onConvertPdf,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<{ name: string; base64: string; sizeKb: number } | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [layout, setLayout] = useState<NotebookLayout>('cornell');
  const [folderId, setFolderId] = useState<string>(
    defaultFolderId === 'all' ? 'root' : defaultFolderId
  );
  const [difficultyLevel, setDifficultyLevel] = useState<'everyday' | 'student' | 'detailed'>('student');

  const readFileAsBase64 = (file: File) => {
    setFileError(null);
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setFileError('Please select a valid PDF file (.pdf).');
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setFileError('Please choose a PDF smaller than 20 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      setSelectedFile({
        name: file.name,
        base64,
        sizeKb: Math.max(1, Math.round(file.size / 1024)),
      });
    };
    reader.onerror = () => {
      setFileError('Could not read the selected PDF file.');
    };
    reader.readAsDataURL(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) readFileAsBase64(file);
  };

  const handleConvert = async () => {
    if (!selectedFile) return;
    await onConvertPdf({
      fileName: selectedFile.name,
      pdfBase64: selectedFile.base64,
      folderId,
      layout,
      difficultyLevel,
    });
  };

  const handleTrySample = async () => {
    const sample = createSampleLecturePdfBase64();
    setSelectedFile({
      name: sample.fileName,
      base64: sample.base64,
      sizeKb: 2,
    });
    await onConvertPdf({
      fileName: sample.fileName,
      pdfBase64: sample.base64,
      folderId,
      layout,
      difficultyLevel,
    });
  };

  return (
    <div className="max-w-4xl mx-auto px-6 py-10 space-y-8">
      <div className="space-y-2 max-w-2xl">
        <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900">
          Turn any PDF into handwritten study notes
        </h1>
        <p className="text-base text-slate-600 leading-relaxed">
          Upload lecture slides, research papers, or textbook chapters. FolioInk extracts key ideas into authentic handwritten layouts, syncs folders to your cloud library, and explains tough concepts in plain language.
        </p>
      </div>

      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
        className={`bg-white border-2 border-dashed rounded-xl p-8 text-center transition-colors ${
          dragActive
            ? 'border-blue-600 bg-blue-50/50'
            : 'border-slate-300 hover:border-slate-400'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf,.pdf"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) readFileAsBase64(file);
          }}
        />

        <div className="max-w-md mx-auto space-y-4">
          <div className="w-12 h-12 rounded-xl bg-slate-100 text-blue-700 flex items-center justify-center mx-auto">
            <FileUp className="w-6 h-6" />
          </div>

          {selectedFile ? (
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-900 break-all">{selectedFile.name}</p>
              <p className="text-xs text-slate-500 font-mono-tabular">
                {selectedFile.sizeKb} KB · Ready to transcribe into handwritten notes
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-900">
                Drag and drop a PDF document here
              </p>
              <p className="text-xs text-slate-500">
                Supports lecture notes, research PDFs, and scanned pages up to 20 MB
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              disabled={isConverting}
              onClick={() => fileInputRef.current?.click()}
              className="px-4 py-2 text-sm font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
            >
              {selectedFile ? 'Choose Another PDF' : 'Browse PDF File'}
            </button>

            <button
              type="button"
              disabled={isConverting}
              onClick={handleTrySample}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap"
            >
              <BookOpen className="w-4 h-4 shrink-0" />
              <span>Try Sample Physics PDF</span>
            </button>
          </div>
        </div>
      </div>

      {/* Notebook Layout & Organization Options */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Choose Notebook Layout</h2>
            <span className="text-xs text-slate-500">Switchable anytime after conversion</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
            {LAYOUT_OPTIONS.map((opt) => {
              const active = layout === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLayout(opt.id)}
                  className={`text-left p-2.5 rounded-lg border transition-colors space-y-2 ${
                    active
                      ? 'border-blue-600 bg-blue-50/40 ring-1 ring-blue-600'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  {renderMiniLayoutSvg(opt.id)}
                  <div>
                    <p className="text-xs font-semibold text-slate-900 truncate">{opt.label}</p>
                    <p className="text-[11px] text-slate-500 truncate">{opt.subtitle}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2 border-t border-slate-100">
          <div className="space-y-2">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <Folder className="w-3.5 h-3.5 text-slate-500" />
              <span>Save into Folder</span>
            </label>
            <select
              value={folderId}
              onChange={(e) => setFolderId(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600"
            >
              <option value="root">Unfiled Inbox</option>
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-700 block">
              AI Explanation Style
            </label>
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
              {[
                { id: 'everyday' as const, label: 'Plain & Easy' },
                { id: 'student' as const, label: 'Balanced' },
                { id: 'detailed' as const, label: 'Detailed' },
              ].map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setDifficultyLevel(mode.id)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    difficultyLevel === mode.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {(fileError || conversionError) && (
          <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{fileError || conversionError}</span>
          </div>
        )}

        <div className="flex items-center justify-between gap-4 pt-2">
          <p className="text-xs text-slate-500">
            Includes handwritten sections, Cornell cues, plain-English summary, and concept analogies.
          </p>
          <button
            type="button"
            disabled={!selectedFile || isConverting}
            onClick={handleConvert}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {isConverting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Converting PDF...</span>
              </>
            ) : (
              <>
                <PenTool className="w-4 h-4" />
                <span>Convert to Handwritten Notes</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
