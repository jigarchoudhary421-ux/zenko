import { useEffect, useState } from 'react';
import { BookOpen, FileUp, Folder, LogIn, LogOut } from 'lucide-react';
import { AiTutorPanel } from './components/AiTutorPanel';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FolderSidebar } from './components/FolderSidebar';
import { NotebookCanvas } from './components/NotebookCanvas';
import { PdfUploadPanel } from './components/PdfUploadPanel';
import { useCloudWorkspace } from './hooks/useCloudWorkspace';
import {
  FolderColor,
  MarginAnnotation,
  NotebookDoc,
  NotebookLayout,
} from './types/notebook';

type MainView = 'upload' | 'notebook' | 'library';

function FolioInkWorkspace() {
  const {
    user,
    authReady,
    authError,
    syncStatus,
    lastSyncedAt,
    folders,
    notebooks,
    signInWithGoogle,
    signOutUser,
    createFolder,
    renameOrUpdateFolder,
    deleteFolder,
    createNotebook,
    updateNotebookStyle,
    moveOrRenameNotebook,
    updateNotebookContent,
    deleteNotebook,
  } = useCloudWorkspace();

  const [selectedFolderId, setSelectedFolderId] = useState<string>('all');
  const [selectedNotebookId, setSelectedNotebookId] = useState<string | null>(null);
  const [mainView, setMainView] = useState<MainView>('upload');
  const [isTutorOpen, setIsTutorOpen] = useState<boolean>(true);
  const [isConverting, setIsConverting] = useState<boolean>(false);
  const [conversionError, setConversionError] = useState<string | null>(null);
  const [prefilledExplain, setPrefilledExplain] = useState<{
    heading: string;
    content: string;
  } | null>(null);

  const activeNotebook: NotebookDoc | null =
    notebooks.find((n) => n.id === selectedNotebookId) ?? null;

  useEffect(() => {
    if (selectedNotebookId && !activeNotebook && notebooks.length > 0) {
      setSelectedNotebookId(notebooks[0].id);
    } else if (selectedNotebookId && !activeNotebook && notebooks.length === 0) {
      setSelectedNotebookId(null);
      setMainView('upload');
    }
  }, [selectedNotebookId, activeNotebook, notebooks]);

  const handleConvertPdf = async (params: {
    fileName: string;
    pdfBase64: string;
    folderId: string;
    layout: NotebookLayout;
    difficultyLevel: 'everyday' | 'student' | 'detailed';
  }) => {
    setIsConverting(true);
    setConversionError(null);
    try {
      const response = await fetch('/api/pdf/convert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: params.fileName,
          pdfBase64: params.pdfBase64,
          difficultyLevel: params.difficultyLevel,
        }),
      });

      const data = (await response.json()) as {
        title?: string;
        pageCount?: number;
        summary?: string;
        plainEnglishSummary?: string;
        keyTakeaways?: string[];
        sections?: NotebookDoc['sections'];
        concepts?: NotebookDoc['concepts'];
        error?: string;
      };

      if (!response.ok) {
        throw new Error(data.error || 'Failed to convert PDF.');
      }

      const created = await createNotebook({
        folderId: params.folderId,
        title: data.title || params.fileName.replace(/\.pdf$/i, ''),
        sourceFileName: params.fileName,
        pageCount: data.pageCount ?? 1,
        layout: params.layout,
        inkStyle: 'fountain-blue',
        paperTone: 'ivory',
        fontStyle: 'caveat',
        summary: data.summary || '',
        plainEnglishSummary: data.plainEnglishSummary || '',
        keyTakeaways: data.keyTakeaways || [],
        sections: data.sections || [],
        concepts: data.concepts || [],
        annotations: [],
      });

      setSelectedNotebookId(created.id);
      setMainView('notebook');
      setIsTutorOpen(true);
    } catch (err) {
      setConversionError(
        err instanceof Error ? err.message : 'Unable to process PDF right now.'
      );
    } finally {
      setIsConverting(false);
    }
  };

  const handleCreateFolder = async (
    name: string,
    parentId: string,
    color: FolderColor
  ) => {
    const created = await createFolder(name, parentId, color);
    setSelectedFolderId(created.id);
  };

  const handleAddAnnotation = async (
    sectionId: string,
    text: string,
    kind: MarginAnnotation['kind']
  ) => {
    if (!activeNotebook) return;
    const nextAnnotation: MarginAnnotation = {
      id: `ann_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      sectionId,
      text: text.slice(0, 400),
      kind,
      createdAtIso: new Date().toISOString(),
    };
    const nextList = [...activeNotebook.annotations, nextAnnotation].slice(0, 50);
    await updateNotebookContent(activeNotebook.id, { annotations: nextList });
  };

  const handleRemoveAnnotation = async (annotationId: string) => {
    if (!activeNotebook) return;
    const nextList = activeNotebook.annotations.filter((a) => a.id !== annotationId);
    await updateNotebookContent(activeNotebook.id, { annotations: nextList });
  };

  const handlePinAiToNotebook = async (sectionId: string, noteText: string) => {
    await handleAddAnnotation(sectionId, noteText, 'ai-pin');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8FA] text-slate-900">
      {/* Three-Zone Top Bar */}
      <header className="no-print flex items-center justify-between gap-8 px-6 py-3 bg-white border-b border-slate-200 sticky top-0 z-30">
        {/* Zone 1: Single-element brand wordmark */}
        <button
          type="button"
          onClick={() => setMainView(activeNotebook ? 'notebook' : 'upload')}
          className="font-display text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          FolioInk
        </button>

        {/* Zone 2: Concise single-line navigation */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <button
            type="button"
            onClick={() => setMainView('upload')}
            className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors ${
              mainView === 'upload'
                ? 'text-slate-900 border-b-2 border-blue-700'
                : 'hover:text-slate-900'
            }`}
          >
            Upload PDF
          </button>
          <button
            type="button"
            onClick={() => {
              if (activeNotebook) {
                setMainView('notebook');
              } else if (notebooks.length > 0) {
                setSelectedNotebookId(notebooks[0].id);
                setMainView('notebook');
              } else {
                setMainView('library');
              }
            }}
            className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors ${
              mainView === 'notebook'
                ? 'text-slate-900 border-b-2 border-blue-700'
                : 'hover:text-slate-900'
            }`}
          >
            Notebooks
          </button>
          <button
            type="button"
            onClick={() => setMainView('library')}
            className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors ${
              mainView === 'library'
                ? 'text-slate-900 border-b-2 border-blue-700'
                : 'hover:text-slate-900'
            }`}
          >
            Folders
          </button>
          <button
            type="button"
            onClick={() => {
              if (!activeNotebook && notebooks.length > 0) {
                setSelectedNotebookId(notebooks[0].id);
              }
              if (activeNotebook || notebooks.length > 0) {
                setMainView('notebook');
                setIsTutorOpen((prev) => (mainView === 'notebook' ? !prev : true));
              } else {
                setMainView('upload');
              }
            }}
            className="whitespace-nowrap shrink-0 pb-0.5 hover:text-slate-900 transition-colors"
          >
            AI Tutor
          </button>
        </nav>

        {/* Zone 3: Single Primary Account/Sync Action */}
        <div className="flex items-center gap-3 shrink-0">
          {!authReady ? (
            <span className="text-xs text-slate-400 whitespace-nowrap">Loading...</span>
          ) : user ? (
            <button
              type="button"
              onClick={signOutUser}
              title={`Signed in as ${user.email ?? user.displayName ?? 'User'}`}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <span className="max-w-[140px] truncate">
                {user.displayName || user.email || 'Account'}
              </span>
              <LogOut className="w-3.5 h-3.5 shrink-0" />
            </button>
          ) : (
            <button
              type="button"
              onClick={signInWithGoogle}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" />
              <span>Sign in to Sync</span>
            </button>
          )}
        </div>
      </header>

      {authError && (
        <div className="no-print bg-rose-50 border-b border-rose-200 px-6 py-2 text-xs text-rose-800">
          {authError}
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        <FolderSidebar
          folders={folders}
          notebooks={notebooks}
          selectedFolderId={selectedFolderId}
          selectedNotebookId={selectedNotebookId}
          syncStatus={syncStatus}
          lastSyncedAt={lastSyncedAt}
          isSignedIn={Boolean(user)}
          onSelectFolder={(folderId) => {
            setSelectedFolderId(folderId);
            if (mainView === 'upload') setMainView('library');
          }}
          onSelectNotebook={(id) => {
            setSelectedNotebookId(id);
            setMainView('notebook');
          }}
          onCreateFolder={handleCreateFolder}
          onRenameFolder={(folderId, name) => renameOrUpdateFolder(folderId, { name })}
          onDeleteFolder={deleteFolder}
          onMoveNotebook={(nbId, folderId) => moveOrRenameNotebook(nbId, { folderId })}
          onDeleteNotebook={deleteNotebook}
          onOpenUpload={() => setMainView('upload')}
        />

        <main className="flex-1 flex min-w-0">
          {mainView === 'upload' && (
            <div className="flex-1 overflow-y-auto">
              <PdfUploadPanel
                folders={folders}
                defaultFolderId={selectedFolderId}
                isConverting={isConverting}
                conversionError={conversionError}
                onConvertPdf={handleConvertPdf}
              />
            </div>
          )}

          {mainView === 'library' && (
            <div className="flex-1 overflow-y-auto p-6 sm:p-8">
              <div className="max-w-5xl mx-auto space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h1 className="font-display text-2xl font-semibold text-slate-900">
                      {selectedFolderId === 'all'
                        ? 'All Handwritten Notebooks'
                        : selectedFolderId === 'root'
                          ? 'Unfiled Inbox'
                          : folders.find((f) => f.id === selectedFolderId)?.name ?? 'Folder'}
                    </h1>
                    <p className="text-sm text-slate-500 mt-0.5">
                      Organize notebooks into folders and switch paper layouts anytime.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMainView('upload')}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <FileUp className="w-4 h-4" />
                    <span>Upload PDF</span>
                  </button>
                </div>

                {notebooks.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
                    <BookOpen className="w-8 h-8 text-slate-400 mx-auto" />
                    <h2 className="text-base font-semibold text-slate-900">
                      Your library is empty
                    </h2>
                    <p className="text-sm text-slate-500 max-w-md mx-auto">
                      Convert your first PDF lecture or article into handwritten notes with plain-language AI explanations.
                    </p>
                    <button
                      type="button"
                      onClick={() => setMainView('upload')}
                      className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
                    >
                      Convert Your First PDF
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                    {notebooks
                      .filter((nb) =>
                        selectedFolderId === 'all' ? true : nb.folderId === selectedFolderId
                      )
                      .map((nb) => {
                        const folderName =
                          nb.folderId === 'root'
                            ? 'Unfiled Inbox'
                            : folders.find((f) => f.id === nb.folderId)?.name ?? 'Inbox';
                        return (
                          <div
                            key={nb.id}
                            className="bg-white border border-slate-200 hover:border-blue-400 rounded-xl p-5 flex flex-col justify-between gap-4 transition-colors"
                          >
                            <div className="space-y-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedNotebookId(nb.id);
                                  setMainView('notebook');
                                }}
                                className="text-left space-y-1.5 w-full"
                              >
                                <h3 className="font-display text-lg font-semibold text-slate-900 hover:text-blue-700 line-clamp-2">
                                  {nb.title}
                                </h3>
                                <p className="text-xs text-slate-500">
                                  {nb.layout} · {nb.pageCount} pg · {nb.sections.length} sections
                                </p>
                              </button>
                              <p className="text-xs text-slate-600 line-clamp-3 leading-relaxed">
                                {nb.plainEnglishSummary}
                              </p>
                            </div>

                            <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs text-slate-500">
                              <span className="inline-flex items-center gap-1.5 truncate">
                                <Folder className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <span className="truncate">{folderName}</span>
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedNotebookId(nb.id);
                                  setMainView('notebook');
                                }}
                                className="font-semibold text-blue-700 hover:text-blue-900 whitespace-nowrap"
                              >
                                Open Notes
                              </button>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            </div>
          )}

          {mainView === 'notebook' && activeNotebook && (
            <>
              <NotebookCanvas
                notebook={activeNotebook}
                folders={folders}
                isTutorOpen={isTutorOpen}
                onToggleTutor={() => setIsTutorOpen((prev) => !prev)}
                onUpdateStyle={(style) => updateNotebookStyle(activeNotebook.id, style)}
                onMoveOrRename={(updates) => moveOrRenameNotebook(activeNotebook.id, updates)}
                onAddAnnotation={handleAddAnnotation}
                onRemoveAnnotation={handleRemoveAnnotation}
                onExplainSection={(heading, content) => {
                  setPrefilledExplain({ heading, content });
                  setIsTutorOpen(true);
                }}
              />

              {isTutorOpen && (
                <AiTutorPanel
                  notebook={activeNotebook}
                  prefilledQuery={prefilledExplain}
                  onPinToNotebook={handlePinAiToNotebook}
                  onUpdatePlainSummary={(plainEnglishSummary, keyTakeaways) =>
                    updateNotebookContent(activeNotebook.id, {
                      plainEnglishSummary,
                      keyTakeaways,
                    })
                  }
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <FolioInkWorkspace />
    </ErrorBoundary>
  );
}
