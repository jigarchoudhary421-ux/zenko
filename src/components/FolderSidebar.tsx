import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Cloud,
  CloudOff,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { FolderColor, FolderItem, NotebookDoc } from '../types/notebook';
import { SyncStatus } from '../hooks/useCloudWorkspace';

interface FolderSidebarProps {
  folders: FolderItem[];
  notebooks: NotebookDoc[];
  selectedFolderId: string;
  selectedNotebookId: string | null;
  syncStatus: SyncStatus;
  lastSyncedAt: Date | null;
  isSignedIn: boolean;
  onSelectFolder: (folderId: string) => void;
  onSelectNotebook: (notebookId: string) => void;
  onCreateFolder: (name: string, parentId: string, color: FolderColor) => Promise<void>;
  onRenameFolder: (folderId: string, name: string) => Promise<void>;
  onDeleteFolder: (folderId: string) => Promise<void>;
  onMoveNotebook: (notebookId: string, folderId: string) => Promise<void>;
  onDeleteNotebook: (notebookId: string) => Promise<void>;
  onOpenUpload: () => void;
}

const FOLDER_COLORS: { id: FolderColor; dotClass: string; iconClass: string }[] = [
  { id: 'indigo', dotClass: 'bg-blue-600', iconClass: 'text-blue-700' },
  { id: 'emerald', dotClass: 'bg-emerald-600', iconClass: 'text-emerald-700' },
  { id: 'amber', dotClass: 'bg-amber-600', iconClass: 'text-amber-700' },
  { id: 'rose', dotClass: 'bg-rose-600', iconClass: 'text-rose-700' },
  { id: 'slate', dotClass: 'bg-slate-600', iconClass: 'text-slate-600' },
];

function getFolderColorClass(color: FolderColor): string {
  return FOLDER_COLORS.find((c) => c.id === color)?.iconClass ?? 'text-blue-700';
}

export const FolderSidebar: React.FC<FolderSidebarProps> = ({
  folders,
  notebooks,
  selectedFolderId,
  selectedNotebookId,
  syncStatus,
  lastSyncedAt,
  isSignedIn,
  onSelectFolder,
  onSelectNotebook,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onMoveNotebook,
  onDeleteNotebook,
  onOpenUpload,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [creatingParentId, setCreatingParentId] = useState<string | null>(null);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderColor, setNewFolderColor] = useState<FolderColor>('indigo');
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [dragOverFolderId, setDragOverFolderId] = useState<string | null>(null);

  const rootFolders = useMemo(
    () => folders.filter((f) => f.parentId === 'root'),
    [folders]
  );

  const childrenMap = useMemo(() => {
    const map = new Map<string, FolderItem[]>();
    for (const f of folders) {
      if (f.parentId !== 'root') {
        const arr = map.get(f.parentId) ?? [];
        arr.push(f);
        map.set(f.parentId, arr);
      }
    }
    return map;
  }, [folders]);

  const notebookCountByFolder = useMemo(() => {
    const counts = new Map<string, number>();
    for (const nb of notebooks) {
      counts.set(nb.folderId, (counts.get(nb.folderId) ?? 0) + 1);
    }
    return counts;
  }, [notebooks]);

  const filteredNotebooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notebooks.filter((nb) => {
      const folderMatch =
        selectedFolderId === 'all'
          ? true
          : selectedFolderId === 'root'
            ? nb.folderId === 'root'
            : nb.folderId === selectedFolderId;
      if (!folderMatch) return false;
      if (!q) return true;
      return (
        nb.title.toLowerCase().includes(q) ||
        nb.sourceFileName.toLowerCase().includes(q) ||
        nb.summary.toLowerCase().includes(q)
      );
    });
  }, [notebooks, selectedFolderId, searchQuery]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim() || creatingParentId === null) return;
    await onCreateFolder(newFolderName.trim(), creatingParentId, newFolderColor);
    setNewFolderName('');
    setCreatingParentId(null);
  };

  const handleRenameSubmit = async (e: React.FormEvent, folderId: string) => {
    e.preventDefault();
    if (!editingName.trim()) return;
    await onRenameFolder(folderId, editingName.trim());
    setEditingFolderId(null);
    setEditingName('');
  };

  const handleDropOnFolder = async (e: React.DragEvent, targetFolderId: string) => {
    e.preventDefault();
    setDragOverFolderId(null);
    const nbId = e.dataTransfer.getData('text/notebook-id');
    if (nbId) {
      await onMoveNotebook(nbId, targetFolderId);
    }
  };

  const renderFolderRow = (folder: FolderItem, depth = 0) => {
    const children = childrenMap.get(folder.id) ?? [];
    const hasChildren = children.length > 0;
    const isExpanded = expandedIds[folder.id] ?? true;
    const isSelected = selectedFolderId === folder.id;
    const count = notebookCountByFolder.get(folder.id) ?? 0;

    return (
      <div key={folder.id}>
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOverFolderId(folder.id);
          }}
          onDragLeave={() => setDragOverFolderId(null)}
          onDrop={(e) => handleDropOnFolder(e, folder.id)}
          className={`group flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg text-sm transition-colors ${
            dragOverFolderId === folder.id
              ? 'bg-blue-50 ring-1 ring-blue-500'
              : isSelected
                ? 'bg-slate-100 text-slate-900 font-medium'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
          }`}
          style={{ paddingLeft: `${10 + depth * 14}px` }}
        >
          {editingFolderId === folder.id ? (
            <form
              onSubmit={(e) => handleRenameSubmit(e, folder.id)}
              className="flex-1 flex items-center gap-1"
            >
              <input
                type="text"
                value={editingName}
                onChange={(e) => setEditingName(e.target.value)}
                autoFocus
                onBlur={() => setEditingFolderId(null)}
                className="w-full px-1.5 py-0.5 text-xs bg-white border border-blue-500 rounded outline-none"
              />
            </form>
          ) : (
            <button
              type="button"
              onClick={() => onSelectFolder(folder.id)}
              className="flex-1 flex items-center gap-2 min-w-0 text-left"
            >
              {hasChildren ? (
                <span
                  onClick={(ev) => {
                    ev.stopPropagation();
                    setExpandedIds((prev) => ({ ...prev, [folder.id]: !isExpanded }));
                  }}
                  className="text-slate-400 hover:text-slate-700 shrink-0"
                >
                  {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </span>
              ) : (
                <span className="w-3.5 shrink-0" />
              )}
              {isSelected ? (
                <FolderOpen className={`w-4 h-4 shrink-0 ${getFolderColorClass(folder.color)}`} />
              ) : (
                <Folder className={`w-4 h-4 shrink-0 ${getFolderColorClass(folder.color)}`} />
              )}
              <span className="truncate">{folder.name}</span>
            </button>
          )}

          <div className="flex items-center gap-1 shrink-0">
            <span className="text-xs text-slate-400 font-mono-tabular">{count}</span>
            <div className="hidden group-hover:flex items-center gap-0.5">
              {depth === 0 && (
                <button
                  type="button"
                  title="New subfolder"
                  onClick={() => {
                    setCreatingParentId(folder.id);
                    setNewFolderName('');
                  }}
                  className="p-1 text-slate-400 hover:text-slate-700 rounded"
                >
                  <Plus className="w-3 h-3" />
                </button>
              )}
              <button
                type="button"
                title="Rename folder"
                onClick={() => {
                  setEditingFolderId(folder.id);
                  setEditingName(folder.name);
                }}
                className="p-1 text-slate-400 hover:text-slate-700 rounded"
              >
                <Pencil className="w-3 h-3" />
              </button>
              <button
                type="button"
                title="Delete folder"
                onClick={() => onDeleteFolder(folder.id)}
                className="p-1 text-slate-400 hover:text-rose-600 rounded"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>

        {hasChildren && isExpanded && (
          <div className="mt-0.5 space-y-0.5">
            {children.map((child) => renderFolderRow(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <aside className="no-print w-full lg:w-72 shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col lg:h-[calc(100vh-57px)]">
      {/* Primary Action + Search */}
      <div className="p-4 border-b border-slate-200 space-y-3">
        <button
          type="button"
          onClick={onOpenUpload}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>Convert New PDF</span>
        </button>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search notes or PDFs..."
            className="w-full pl-9 pr-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600 transition-colors"
          />
        </div>
      </div>

      {/* Organized Folders Section */}
      <div className="p-3 border-b border-slate-200 space-y-1.5 max-h-64 overflow-y-auto">
        <div className="flex items-center justify-between px-2 py-1">
          <span className="text-xs font-semibold text-slate-500">Folders</span>
          <button
            type="button"
            onClick={() => {
              setCreatingParentId('root');
              setNewFolderName('');
            }}
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900 whitespace-nowrap"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            <span>New Folder</span>
          </button>
        </div>

        {creatingParentId !== null && (
          <form onSubmit={handleCreateSubmit} className="p-2 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
            <input
              type="text"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder={creatingParentId === 'root' ? 'Folder name...' : 'Subfolder name...'}
              autoFocus
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:border-blue-600"
            />
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {FOLDER_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setNewFolderColor(c.id)}
                    aria-label={`Folder color ${c.id}`}
                    className={`w-4 h-4 rounded-full ${c.dotClass} ${
                      newFolderColor === c.id ? 'ring-2 ring-offset-1 ring-slate-800' : 'opacity-65 hover:opacity-100'
                    }`}
                  />
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setCreatingParentId(null)}
                  className="px-2 py-1 text-xs text-slate-600 hover:text-slate-900"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-2.5 py-1 text-xs font-medium text-white bg-blue-700 rounded hover:bg-blue-800"
                >
                  Create
                </button>
              </div>
            </div>
          </form>
        )}

        <button
          type="button"
          onClick={() => onSelectFolder('all')}
          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-sm transition-colors ${
            selectedFolderId === 'all'
              ? 'bg-slate-100 text-slate-900 font-medium'
              : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
          }`}
        >
          <span className="flex items-center gap-2 truncate">
            <FileText className="w-4 h-4 text-slate-500 shrink-0" />
            <span className="truncate">All Notebooks</span>
          </span>
          <span className="text-xs text-slate-400 font-mono-tabular">{notebooks.length}</span>
        </button>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOverFolderId('root');
          }}
          onDragLeave={() => setDragOverFolderId(null)}
          onDrop={(e) => handleDropOnFolder(e, 'root')}
          className={`rounded-lg ${dragOverFolderId === 'root' ? 'bg-blue-50 ring-1 ring-blue-500' : ''}`}
        >
          <button
            type="button"
            onClick={() => onSelectFolder('root')}
            className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-sm transition-colors ${
              selectedFolderId === 'root'
                ? 'bg-slate-100 text-slate-900 font-medium'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <span className="flex items-center gap-2 truncate">
              <Folder className="w-4 h-4 text-slate-400 shrink-0" />
              <span className="truncate">Unfiled Inbox</span>
            </span>
            <span className="text-xs text-slate-400 font-mono-tabular">
              {notebookCountByFolder.get('root') ?? 0}
            </span>
          </button>
        </div>

        <div className="space-y-0.5">{rootFolders.map((folder) => renderFolderRow(folder, 0))}</div>
      </div>

      {/* Notebooks in Active Folder */}
      <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
        <div className="flex items-center justify-between px-2 py-1">
          <span className="text-xs font-semibold text-slate-500">Notebooks</span>
          <span className="text-xs text-slate-400 font-mono-tabular">{filteredNotebooks.length}</span>
        </div>

        {filteredNotebooks.length === 0 ? (
          <div className="px-3 py-6 text-center space-y-2">
            <p className="text-xs text-slate-500">
              {notebooks.length === 0
                ? 'No converted notebooks yet. Upload a PDF to create your first handwritten notebook.'
                : 'No notebooks match this folder or search filter.'}
            </p>
          </div>
        ) : (
          filteredNotebooks.map((nb) => {
            const active = selectedNotebookId === nb.id;
            const folderName =
              nb.folderId === 'root'
                ? 'Inbox'
                : folders.find((f) => f.id === nb.folderId)?.name ?? 'Inbox';
            return (
              <div
                key={nb.id}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData('text/notebook-id', nb.id);
                }}
                className={`group relative rounded-lg border transition-colors ${
                  active
                    ? 'bg-blue-50/70 border-blue-300'
                    : 'bg-white border-slate-200 hover:border-slate-300'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectNotebook(nb.id)}
                  className="w-full text-left p-2.5 pr-8 space-y-1"
                >
                  <p className="text-sm font-medium text-slate-900 truncate">{nb.title}</p>
                  <p className="text-xs text-slate-500 truncate">
                    {nb.layout === 'cornell'
                      ? 'Cornell'
                      : nb.layout === 'lined'
                        ? 'Ruled'
                        : nb.layout === 'dotgrid'
                          ? 'Dot Grid'
                          : nb.layout === 'graph'
                            ? 'Graph'
                            : 'Blank'}{' '}
                    · {folderName} · <span className="font-mono-tabular">{nb.sections.length}</span> sec
                  </p>
                </button>
                <button
                  type="button"
                  title="Delete notebook"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteNotebook(nb.id);
                  }}
                  className="hidden group-hover:flex items-center justify-center absolute right-2 top-2.5 p-1 text-slate-400 hover:text-rose-600 rounded"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* Cloud Sync Footer */}
      <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2 text-xs text-slate-600">
        <span className="flex items-center gap-2 truncate">
          {isSignedIn ? (
            <Cloud className="w-3.5 h-3.5 text-blue-700 shrink-0" />
          ) : (
            <CloudOff className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          )}
          <span className="truncate">
            {!isSignedIn
              ? 'Session only (sign in to sync)'
              : syncStatus === 'syncing'
                ? 'Syncing to cloud...'
                : 'Cloud synced'}
          </span>
        </span>
        {isSignedIn && lastSyncedAt && (
          <span className="text-slate-400 font-mono-tabular shrink-0">
            {lastSyncedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </span>
        )}
      </div>
    </aside>
  );
};
