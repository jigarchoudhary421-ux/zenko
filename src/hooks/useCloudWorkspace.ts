import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  FolderColor,
  FolderItem,
  HandwritingFont,
  InkStyle,
  MarginAnnotation,
  NotebookDoc,
  NotebookLayout,
  PaperTone,
} from '../types/notebook';

export type SyncStatus = 'local' | 'syncing' | 'synced';

function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
}

function clamp(str: string, max: number): string {
  const trimmed = str.trim();
  return trimmed.length > max ? trimmed.slice(0, max) : trimmed;
}

function toTimestampMillis(ts: unknown): number {
  if (ts instanceof Timestamp) return ts.toMillis();
  if (typeof ts === 'number') return ts;
  if (ts && typeof ts === 'object' && 'seconds' in ts) {
    const secs = (ts as { seconds: number }).seconds;
    return typeof secs === 'number' ? secs * 1000 : 0;
  }
  return 0;
}

function sanitizeNotebookPayload(
  nb: NotebookDoc,
  ownerId: string,
  validFolderIds: Set<string>
): Record<string, unknown> {
  const safeFolderId =
    nb.folderId === 'root' || validFolderIds.has(nb.folderId) ? nb.folderId : 'root';

  return {
    id: nb.id,
    ownerId,
    folderId: safeFolderId,
    title: clamp(nb.title || 'Untitled Notes', 160),
    sourceFileName: clamp(nb.sourceFileName || 'document.pdf', 200),
    pageCount: Math.max(1, Math.min(500, Math.round(nb.pageCount || 1))),
    layout: nb.layout,
    inkStyle: nb.inkStyle,
    paperTone: nb.paperTone,
    fontStyle: nb.fontStyle,
    summary: clamp(nb.summary || '', 6000),
    plainEnglishSummary: clamp(nb.plainEnglishSummary || '', 6000),
    keyTakeaways: nb.keyTakeaways.slice(0, 15).map((t) => clamp(t, 400)),
    sections: nb.sections.slice(0, 40),
    concepts: nb.concepts.slice(0, 25),
    annotations: nb.annotations.slice(0, 50),
  };
}

export function useCloudWorkspace() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('local');
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [cloudFolders, setCloudFolders] = useState<FolderItem[]>([]);
  const [cloudNotebooks, setCloudNotebooks] = useState<NotebookDoc[]>([]);

  const [localFolders, setLocalFolders] = useState<FolderItem[]>([]);
  const [localNotebooks, setLocalNotebooks] = useState<NotebookDoc[]>([]);

  // Track auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (nextUser) {
        setSyncStatus('syncing');
        const profilePath = `users/${nextUser.uid}/private/profile`;
        try {
          const profileRef = doc(db, 'users', nextUser.uid, 'private', 'profile');
          const snap = await getDoc(profileRef);
          if (!snap.exists()) {
            await setDoc(profileRef, {
              uid: nextUser.uid,
              email: clamp(nextUser.email || 'user@example.com', 320),
              displayName: clamp(nextUser.displayName || 'FolioInk Reader', 120),
              defaultLayout: 'cornell',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, profilePath);
        }
      } else {
        setCloudFolders([]);
        setCloudNotebooks([]);
        setSyncStatus('local');
      }
    });
    return () => unsub();
  }, []);

  // Real-time Firestore listeners when authenticated
  useEffect(() => {
    if (!authReady || !user) return;

    const uid = user.uid;
    const foldersPath = `users/${uid}/folders`;
    const notebooksPath = `users/${uid}/notebooks`;

    const foldersQuery = query(
      collection(db, 'users', uid, 'folders'),
      where('ownerId', '==', uid)
    );
    const notebooksQuery = query(
      collection(db, 'users', uid, 'notebooks'),
      where('ownerId', '==', uid)
    );

    const unsubFolders = onSnapshot(
      foldersQuery,
      (snapshot) => {
        const list: FolderItem[] = snapshot.docs.map((d) => d.data() as FolderItem);
        list.sort((a, b) => a.name.localeCompare(b.name));
        setCloudFolders(list);
        setSyncStatus('synced');
        setLastSyncedAt(new Date());
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, foldersPath);
      }
    );

    const unsubNotebooks = onSnapshot(
      notebooksQuery,
      (snapshot) => {
        const list: NotebookDoc[] = snapshot.docs.map((d) => d.data() as NotebookDoc);
        list.sort(
          (a, b) => toTimestampMillis(b.updatedAt) - toTimestampMillis(a.updatedAt)
        );
        setCloudNotebooks(list);
        setSyncStatus('synced');
        setLastSyncedAt(new Date());
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, notebooksPath);
      }
    );

    return () => {
      unsubFolders();
      unsubNotebooks();
    };
  }, [authReady, user]);

  // Migrate any session-local folders/notebooks to cloud when user signs in
  useEffect(() => {
    if (!user || (localFolders.length === 0 && localNotebooks.length === 0)) return;

    const migrate = async () => {
      const uid = user.uid;
      setSyncStatus('syncing');
      const batch = writeBatch(db);
      const validIds = new Set<string>(cloudFolders.map((f) => f.id));

      for (const f of localFolders) {
        validIds.add(f.id);
        const ref = doc(db, 'users', uid, 'folders', f.id);
        batch.set(ref, {
          id: f.id,
          ownerId: uid,
          name: clamp(f.name, 80),
          parentId: f.parentId === 'root' || validIds.has(f.parentId) ? f.parentId : 'root',
          color: f.color,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      for (const nb of localNotebooks) {
        const ref = doc(db, 'users', uid, 'notebooks', nb.id);
        batch.set(ref, {
          ...sanitizeNotebookPayload(nb, uid, validIds),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      try {
        await batch.commit();
        setLocalFolders([]);
        setLocalNotebooks([]);
        setSyncStatus('synced');
        setLastSyncedAt(new Date());
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}/notebooks`);
      }
    };

    migrate();
  }, [user, localFolders, localNotebooks, cloudFolders]);

  const folders = useMemo(
    () => (user ? cloudFolders : localFolders),
    [user, cloudFolders, localFolders]
  );

  const notebooks = useMemo(
    () => (user ? cloudNotebooks : localNotebooks),
    [user, cloudNotebooks, localNotebooks]
  );

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in with Google.';
      setAuthError(msg);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    await signOut(auth);
  }, []);

  const createFolder = useCallback(
    async (name: string, parentId = 'root', color: FolderColor = 'indigo'): Promise<FolderItem> => {
      const cleanName = clamp(name, 80);
      if (!cleanName) throw new Error('Folder name cannot be empty.');
      const id = makeSafeId('fld');

      if (!user) {
        const item: FolderItem = {
          id,
          ownerId: 'local',
          name: cleanName,
          parentId,
          color,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        setLocalFolders((prev) => [...prev, item].sort((a, b) => a.name.localeCompare(b.name)));
        return item;
      }

      setSyncStatus('syncing');
      const path = `users/${user.uid}/folders/${id}`;
      try {
        const payload = {
          id,
          ownerId: user.uid,
          name: cleanName,
          parentId,
          color,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(doc(db, 'users', user.uid, 'folders', id), payload);
        setSyncStatus('synced');
        setLastSyncedAt(new Date());
        return { ...payload, createdAt: Date.now(), updatedAt: Date.now() };
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user]
  );

  const renameOrUpdateFolder = useCallback(
    async (folderId: string, updates: { name?: string; color?: FolderColor; parentId?: string }) => {
      if (!user) {
        setLocalFolders((prev) =>
          prev
            .map((f) =>
              f.id === folderId
                ? {
                    ...f,
                    name: updates.name ? clamp(updates.name, 80) : f.name,
                    color: updates.color ?? f.color,
                    parentId: updates.parentId ?? f.parentId,
                    updatedAt: Date.now(),
                  }
                : f
            )
            .sort((a, b) => a.name.localeCompare(b.name))
        );
        return;
      }

      setSyncStatus('syncing');
      const path = `users/${user.uid}/folders/${folderId}`;
      try {
        const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
        if (updates.name !== undefined) payload.name = clamp(updates.name, 80);
        if (updates.color !== undefined) payload.color = updates.color;
        if (updates.parentId !== undefined) payload.parentId = updates.parentId;
        await updateDoc(doc(db, 'users', user.uid, 'folders', folderId), payload);
        setSyncStatus('synced');
        setLastSyncedAt(new Date());
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user]
  );

  const deleteFolder = useCallback(
    async (folderId: string) => {
      if (!user) {
        setLocalNotebooks((prev) =>
          prev.map((nb) => (nb.folderId === folderId ? { ...nb, folderId: 'root' } : nb))
        );
        setLocalFolders((prev) =>
          prev
            .filter((f) => f.id !== folderId)
            .map((f) => (f.parentId === folderId ? { ...f, parentId: 'root' } : f))
        );
        return;
      }

      setSyncStatus('syncing');
      const path = `users/${user.uid}/folders/${folderId}`;
      try {
        const batch = writeBatch(db);
        // Move any child notebooks and subfolders safely to 'root'
        for (const nb of cloudNotebooks) {
          if (nb.folderId === folderId) {
            batch.update(doc(db, 'users', user.uid, 'notebooks', nb.id), {
              folderId: 'root',
              updatedAt: serverTimestamp(),
            });
          }
        }
        for (const f of cloudFolders) {
          if (f.parentId === folderId) {
            batch.update(doc(db, 'users', user.uid, 'folders', f.id), {
              parentId: 'root',
              updatedAt: serverTimestamp(),
            });
          }
        }
        batch.delete(doc(db, 'users', user.uid, 'folders', folderId));
        await batch.commit();
        setSyncStatus('synced');
        setLastSyncedAt(new Date());
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user, cloudNotebooks, cloudFolders]
  );

  const createNotebook = useCallback(
    async (
      input: Omit<NotebookDoc, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
    ): Promise<NotebookDoc> => {
      const id = makeSafeId('nb');
      const validIds = new Set(folders.map((f) => f.id));

      if (!user) {
        const created: NotebookDoc = {
          ...input,
          id,
          ownerId: 'local',
          folderId: input.folderId === 'root' || validIds.has(input.folderId) ? input.folderId : 'root',
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        setLocalNotebooks((prev) => [created, ...prev]);
        return created;
      }

      setSyncStatus('syncing');
      const path = `users/${user.uid}/notebooks/${id}`;
      try {
        const baseDoc: NotebookDoc = {
          ...input,
          id,
          ownerId: user.uid,
        };
        const payload = {
          ...sanitizeNotebookPayload(baseDoc, user.uid, validIds),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(doc(db, 'users', user.uid, 'notebooks', id), payload);
        setSyncStatus('synced');
        setLastSyncedAt(new Date());
        return { ...baseDoc, createdAt: Date.now(), updatedAt: Date.now() };
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user, folders]
  );

  const updateNotebookStyle = useCallback(
    async (
      notebookId: string,
      style: {
        layout?: NotebookLayout;
        inkStyle?: InkStyle;
        paperTone?: PaperTone;
        fontStyle?: HandwritingFont;
      }
    ) => {
      if (!user) {
        setLocalNotebooks((prev) =>
          prev.map((nb) =>
            nb.id === notebookId ? { ...nb, ...style, updatedAt: Date.now() } : nb
          )
        );
        return;
      }

      setSyncStatus('syncing');
      const path = `users/${user.uid}/notebooks/${notebookId}`;
      try {
        await updateDoc(doc(db, 'users', user.uid, 'notebooks', notebookId), {
          ...style,
          updatedAt: serverTimestamp(),
        });
        setSyncStatus('synced');
        setLastSyncedAt(new Date());
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user]
  );

  const moveOrRenameNotebook = useCallback(
    async (notebookId: string, updates: { title?: string; folderId?: string }) => {
      if (!user) {
        setLocalNotebooks((prev) =>
          prev.map((nb) =>
            nb.id === notebookId
              ? {
                  ...nb,
                  title: updates.title ? clamp(updates.title, 160) : nb.title,
                  folderId: updates.folderId ?? nb.folderId,
                  updatedAt: Date.now(),
                }
              : nb
          )
        );
        return;
      }

      setSyncStatus('syncing');
      const path = `users/${user.uid}/notebooks/${notebookId}`;
      try {
        const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
        if (updates.title !== undefined) payload.title = clamp(updates.title, 160);
        if (updates.folderId !== undefined) payload.folderId = updates.folderId;
        await updateDoc(doc(db, 'users', user.uid, 'notebooks', notebookId), payload);
        setSyncStatus('synced');
        setLastSyncedAt(new Date());
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user]
  );

  const updateNotebookContent = useCallback(
    async (
      notebookId: string,
      updates: {
        plainEnglishSummary?: string;
        keyTakeaways?: string[];
        annotations?: MarginAnnotation[];
      }
    ) => {
      if (!user) {
        setLocalNotebooks((prev) =>
          prev.map((nb) =>
            nb.id === notebookId
              ? {
                  ...nb,
                  plainEnglishSummary:
                    updates.plainEnglishSummary !== undefined
                      ? clamp(updates.plainEnglishSummary, 6000)
                      : nb.plainEnglishSummary,
                  keyTakeaways:
                    updates.keyTakeaways !== undefined
                      ? updates.keyTakeaways.slice(0, 15).map((t) => clamp(t, 400))
                      : nb.keyTakeaways,
                  annotations:
                    updates.annotations !== undefined
                      ? updates.annotations.slice(0, 50)
                      : nb.annotations,
                  updatedAt: Date.now(),
                }
              : nb
          )
        );
        return;
      }

      setSyncStatus('syncing');
      const path = `users/${user.uid}/notebooks/${notebookId}`;
      try {
        const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
        if (updates.plainEnglishSummary !== undefined) {
          payload.plainEnglishSummary = clamp(updates.plainEnglishSummary, 6000);
        }
        if (updates.keyTakeaways !== undefined) {
          payload.keyTakeaways = updates.keyTakeaways.slice(0, 15).map((t) => clamp(t, 400));
        }
        if (updates.annotations !== undefined) {
          payload.annotations = updates.annotations.slice(0, 50);
        }
        await updateDoc(doc(db, 'users', user.uid, 'notebooks', notebookId), payload);
        setSyncStatus('synced');
        setLastSyncedAt(new Date());
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user]
  );

  const deleteNotebook = useCallback(
    async (notebookId: string) => {
      if (!user) {
        setLocalNotebooks((prev) => prev.filter((nb) => nb.id !== notebookId));
        return;
      }

      setSyncStatus('syncing');
      const path = `users/${user.uid}/notebooks/${notebookId}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'notebooks', notebookId));
        setSyncStatus('synced');
        setLastSyncedAt(new Date());
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user]
  );

  return {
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
  };
}
