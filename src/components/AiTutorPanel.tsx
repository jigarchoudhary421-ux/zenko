import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  GraduationCap,
  Lightbulb,
  Loader2,
  Pin,
  Send,
} from 'lucide-react';
import { AiExplainResponse, NotebookDoc } from '../types/notebook';

interface AiTutorPanelProps {
  notebook: NotebookDoc;
  prefilledQuery: { heading: string; content: string } | null;
  onPinToNotebook: (sectionId: string, noteText: string) => Promise<void>;
  onUpdatePlainSummary: (plainEnglishSummary: string, keyTakeaways: string[]) => Promise<void>;
}

type TutorTab = 'summary' | 'concepts' | 'ask';

export const AiTutorPanel: React.FC<AiTutorPanelProps> = ({
  notebook,
  prefilledQuery,
  onPinToNotebook,
  onUpdatePlainSummary,
}) => {
  const [activeTab, setActiveTab] = useState<TutorTab>('summary');
  const [summaryMode, setSummaryMode] = useState<'plain' | 'structured'>('plain');
  const [rewritingTone, setRewritingTone] = useState<string | null>(null);
  const [expandedConceptId, setExpandedConceptId] = useState<string | null>(
    notebook.concepts[0]?.id ?? null
  );

  // Ask AI Tutor state
  const [question, setQuestion] = useState('');
  const [contextSnippet, setContextSnippet] = useState('');
  const [explainMode, setExplainMode] = useState<'plain' | 'analogy' | 'breakdown'>('plain');
  const [isExplaining, setIsExplaining] = useState(false);
  const [explainResult, setExplainResult] = useState<AiExplainResponse | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [pinnedNotice, setPinnedNotice] = useState<string | null>(null);

  useEffect(() => {
    if (prefilledQuery) {
      setActiveTab('ask');
      setQuestion(`Explain "${prefilledQuery.heading}" in plain language`);
      setContextSnippet(prefilledQuery.content);
    }
  }, [prefilledQuery]);

  const handleRewriteSummary = async (tone: 'eli12' | 'executive' | 'flashcards') => {
    setRewritingTone(tone);
    setAiError(null);
    try {
      const sectionsText = notebook.sections
        .map((s) => `${s.heading}: ${s.bullets.join(' ')}`)
        .join('\n');
      const res = await fetch('/api/ai/summarize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          notebookTitle: notebook.title,
          sectionsText,
          tone,
        }),
      });
      const data = (await res.json()) as {
        plainEnglishSummary?: string;
        keyTakeaways?: string[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Unable to rewrite summary.');
      }
      if (data.plainEnglishSummary) {
        await onUpdatePlainSummary(
          data.plainEnglishSummary,
          data.keyTakeaways ?? notebook.keyTakeaways
        );
        setSummaryMode('plain');
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Failed to update summary.');
    } finally {
      setRewritingTone(null);
    }
  };

  const handleAskExplain = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;
    setIsExplaining(true);
    setAiError(null);
    try {
      const res = await fetch('/api/ai/explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          notebookTitle: notebook.title,
          summary: notebook.summary,
          contextSnippet,
          questionOrConcept: question.trim(),
          mode: explainMode,
        }),
      });
      const data = (await res.json()) as AiExplainResponse & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Unable to explain concept.');
      }
      setExplainResult(data);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Failed to reach AI Tutor.');
    } finally {
      setIsExplaining(false);
    }
  };

  const handlePinNote = async (text: string) => {
    const firstSectionId = notebook.sections[0]?.id ?? 'sec_1';
    await onPinToNotebook(firstSectionId, text);
    setPinnedNotice('Pinned to notebook margin');
    setTimeout(() => setPinnedNotice(null), 2200);
  };

  return (
    <aside className="no-print w-full lg:w-[360px] shrink-0 bg-white border-t lg:border-t-0 lg:border-l border-slate-200 flex flex-col lg:h-[calc(100vh-57px)]">
      {/* Header & Tabs */}
      <div className="p-4 border-b border-slate-200 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <GraduationCap className="w-4 h-4 text-blue-700" />
            <h2 className="text-sm font-semibold text-slate-900">AI Study Companion</h2>
          </div>
          {pinnedNotice && (
            <span className="text-xs font-medium text-emerald-700">{pinnedNotice}</span>
          )}
        </div>

        <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
          {[
            { id: 'summary' as const, label: 'Summary' },
            { id: 'concepts' as const, label: `Concepts (${notebook.concepts.length})` },
            { id: 'ask' as const, label: 'Explain' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {aiError && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
            {aiError}
          </div>
        )}

        {activeTab === 'summary' && (
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-500">Reading Level</span>
              <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
                <button
                  type="button"
                  onClick={() => setSummaryMode('plain')}
                  className={`px-2.5 py-1 text-xs rounded ${
                    summaryMode === 'plain'
                      ? 'bg-white text-slate-900 font-medium shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  Plain English
                </button>
                <button
                  type="button"
                  onClick={() => setSummaryMode('structured')}
                  className={`px-2.5 py-1 text-xs rounded ${
                    summaryMode === 'structured'
                      ? 'bg-white text-slate-900 font-medium shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  Academic
                </button>
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
              <p className="text-sm text-slate-800 leading-relaxed">
                {summaryMode === 'plain' ? notebook.plainEnglishSummary : notebook.summary}
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-500">Rewrite Summary Tone</p>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'eli12' as const, label: 'Simple ELI12' },
                  { id: 'executive' as const, label: 'Key Brief' },
                  { id: 'flashcards' as const, label: 'Q&A Recall' },
                ].map((btn) => (
                  <button
                    key={btn.id}
                    type="button"
                    disabled={rewritingTone !== null}
                    onClick={() => handleRewriteSummary(btn.id)}
                    className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-blue-400 hover:text-blue-700 rounded-lg transition-colors whitespace-nowrap"
                  >
                    {rewritingTone === btn.id ? 'Updating...' : btn.label}
                  </button>
                ))}
              </div>
            </div>

            {notebook.keyTakeaways.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <h3 className="text-xs font-semibold text-slate-500">Key Takeaways</h3>
                <ul className="space-y-2">
                  {notebook.keyTakeaways.map((item, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2 text-xs text-slate-700 leading-relaxed"
                    >
                      <span className="font-mono-tabular text-blue-700 font-semibold">
                        0{idx + 1}.
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {activeTab === 'concepts' && (
          <div className="space-y-3">
            <p className="text-xs text-slate-500 leading-relaxed">
              Complex terms extracted from your PDF and translated into everyday language.
            </p>

            {notebook.concepts.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                No complex terms listed. Use the Explain tab to ask about any idea.
              </p>
            ) : (
              notebook.concepts.map((concept) => {
                const open = expandedConceptId === concept.id;
                return (
                  <div
                    key={concept.id}
                    className="border border-slate-200 rounded-lg overflow-hidden bg-white"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedConceptId(open ? null : concept.id)}
                      className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-left hover:bg-slate-50 transition-colors"
                    >
                      <span className="text-sm font-semibold text-slate-900 truncate">
                        {concept.term}
                      </span>
                      {open ? (
                        <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                    </button>

                    {open && (
                      <div className="px-3.5 pb-3.5 pt-1 border-t border-slate-100 space-y-2.5 text-xs">
                        <div>
                          <span className="font-semibold text-blue-700 block mb-0.5">
                            In Plain Language
                          </span>
                          <p className="text-slate-800 leading-relaxed">
                            {concept.plainExplanation}
                          </p>
                        </div>

                        <div>
                          <span className="font-semibold text-slate-600 block mb-0.5">
                            Everyday Analogy
                          </span>
                          <p className="text-slate-700 leading-relaxed">
                            {concept.everydayAnalogy}
                          </p>
                        </div>

                        {concept.technicalDefinition && (
                          <div className="pt-1 border-t border-slate-100">
                            <span className="font-semibold text-slate-500 block mb-0.5">
                              Technical Definition
                            </span>
                            <p className="text-slate-600 leading-relaxed">
                              {concept.technicalDefinition}
                            </p>
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            handlePinNote(
                              `${concept.term}: ${concept.plainExplanation} (Analogy: ${concept.everydayAnalogy})`
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded transition-colors"
                        >
                          <Pin className="w-3 h-3" />
                          <span>Pin to Notebook Margin</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {activeTab === 'ask' && (
          <div className="space-y-4">
            <form onSubmit={handleAskExplain} className="space-y-3">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 block">
                  What concept feels confusing?
                </label>
                <textarea
                  rows={3}
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Type a term, formula, or question from your PDF..."
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600 resize-none"
                />
              </div>

              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
                {[
                  { id: 'plain' as const, label: 'Plain' },
                  { id: 'analogy' as const, label: 'Analogy' },
                  { id: 'breakdown' as const, label: 'Steps' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setExplainMode(m.id)}
                    className={`py-1 text-xs font-medium rounded-md transition-colors ${
                      explainMode === m.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <button
                type="submit"
                disabled={isExplaining || !question.trim()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 rounded-lg transition-colors"
              >
                {isExplaining ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Explaining simply...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>Explain in Plain Language</span>
                  </>
                )}
              </button>
            </form>

            {explainResult && (
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3 text-xs">
                <div className="flex items-center gap-1.5 text-slate-900 font-semibold text-sm">
                  <Lightbulb className="w-4 h-4 text-blue-700 shrink-0" />
                  <span>{explainResult.heading}</span>
                </div>

                <p className="text-slate-800 leading-relaxed text-[13px]">
                  {explainResult.plainExplanation}
                </p>

                {explainResult.analogy && (
                  <div className="p-2.5 rounded bg-white border border-slate-200 space-y-0.5">
                    <span className="font-semibold text-slate-600 block">Everyday Analogy</span>
                    <p className="text-slate-700 leading-relaxed">{explainResult.analogy}</p>
                  </div>
                )}

                {explainResult.stepByStep.length > 0 && (
                  <div className="space-y-1">
                    <span className="font-semibold text-slate-600 block">Step-by-Step</span>
                    <ol className="space-y-1 list-decimal list-inside text-slate-700">
                      {explainResult.stepByStep.map((step, i) => (
                        <li key={i} className="leading-relaxed">
                          {step}
                        </li>
                      ))}
                    </ol>
                  </div>
                )}

                {explainResult.marginNote && (
                  <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-2">
                    <span className="text-slate-500 flex items-center gap-1">
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Save as handwritten note</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => handlePinNote(explainResult.marginNote)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded transition-colors whitespace-nowrap"
                    >
                      <Pin className="w-3 h-3" />
                      <span>Pin to Page</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
