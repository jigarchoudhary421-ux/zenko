"""Folder and notebook persistence with optional Firebase Firestore sync or local JSON fallback."""

from __future__ import annotations

import json
import os
import time
import uuid
from pathlib import Path
from typing import Any


DATA_FILE = Path(__file__).parent / "folioink_data.json"


def _make_id(prefix: str) -> str:
    return f"{prefix}_{int(time.time())}_{uuid.uuid4().hex[:8]}"


class WorkspaceStore:
    """Stores folders and notebooks in Firestore (when configured) or local JSON."""

    def __init__(self, user_id: str = "default_user") -> None:
        self.user_id = user_id
        self._db = None
        self.mode = "local"

        cred_path = os.environ.get("GOOGLE_APPLICATION_CREDENTIALS", "").strip()
        database_id = os.environ.get("FIRESTORE_DATABASE_ID", "(default)").strip()
        if cred_path and Path(cred_path).exists():
            try:
                import firebase_admin
                from firebase_admin import credentials, firestore

                if not firebase_admin._apps:
                    cred = credentials.Certificate(cred_path)
                    firebase_admin.initialize_app(cred)
                self._db = firestore.client(database_id=database_id)
                self.mode = "firestore"
            except Exception:
                self._db = None
                self.mode = "local"

    # ---------------- Local JSON helpers ----------------
    def _load_local(self) -> dict[str, list[dict[str, Any]]]:
        if not DATA_FILE.exists():
            return {"folders": [], "notebooks": []}
        try:
            return json.loads(DATA_FILE.read_text(encoding="utf-8"))
        except Exception:
            return {"folders": [], "notebooks": []}

    def _save_local(self, data: dict[str, list[dict[str, Any]]]) -> None:
        DATA_FILE.write_text(json.dumps(data, indent=2), encoding="utf-8")

    # ---------------- Folders ----------------
    def list_folders(self) -> list[dict[str, Any]]:
        if self._db:
            docs = (
                self._db.collection("users")
                .document(self.user_id)
                .collection("folders")
                .stream()
            )
            items = [d.to_dict() for d in docs]
        else:
            items = self._load_local()["folders"]
        return sorted(items, key=lambda f: f.get("name", "").lower())

    def create_folder(
        self, name: str, parent_id: str = "root", color: str = "indigo"
    ) -> dict[str, Any]:
        now = time.time()
        folder = {
            "id": _make_id("fld"),
            "ownerId": self.user_id,
            "name": name.strip()[:80],
            "parentId": parent_id,
            "color": color,
            "createdAt": now,
            "updatedAt": now,
        }
        if self._db:
            (
                self._db.collection("users")
                .document(self.user_id)
                .collection("folders")
                .document(folder["id"])
                .set(folder)
            )
        else:
            data = self._load_local()
            data["folders"].append(folder)
            self._save_local(data)
        return folder

    def delete_folder(self, folder_id: str) -> None:
        if self._db:
            user_ref = self._db.collection("users").document(self.user_id)
            for nb in user_ref.collection("notebooks").where("folderId", "==", folder_id).stream():
                nb.reference.update({"folderId": "root", "updatedAt": time.time()})
            for sub in user_ref.collection("folders").where("parentId", "==", folder_id).stream():
                sub.reference.update({"parentId": "root", "updatedAt": time.time()})
            user_ref.collection("folders").document(folder_id).delete()
        else:
            data = self._load_local()
            data["folders"] = [
                {**f, "parentId": "root"} if f.get("parentId") == folder_id else f
                for f in data["folders"]
                if f.get("id") != folder_id
            ]
            data["notebooks"] = [
                {**nb, "folderId": "root"} if nb.get("folderId") == folder_id else nb
                for nb in data["notebooks"]
            ]
            self._save_local(data)

    # ---------------- Notebooks ----------------
    def list_notebooks(self) -> list[dict[str, Any]]:
        if self._db:
            docs = (
                self._db.collection("users")
                .document(self.user_id)
                .collection("notebooks")
                .stream()
            )
            items = [d.to_dict() for d in docs]
        else:
            items = self._load_local()["notebooks"]
        return sorted(items, key=lambda n: float(n.get("updatedAt", 0)), reverse=True)

    def create_notebook(self, notebook_data: dict[str, Any]) -> dict[str, Any]:
        now = time.time()
        notebook = {
            "id": _make_id("nb"),
            "ownerId": self.user_id,
            "folderId": notebook_data.get("folderId", "root"),
            "title": str(notebook_data.get("title", "Untitled Notes"))[:160],
            "sourceFileName": str(notebook_data.get("sourceFileName", "document.pdf"))[:200],
            "pageCount": max(1, int(notebook_data.get("pageCount", 1))),
            "layout": notebook_data.get("layout", "cornell"),
            "inkStyle": notebook_data.get("inkStyle", "fountain-blue"),
            "paperTone": notebook_data.get("paperTone", "ivory"),
            "fontStyle": notebook_data.get("fontStyle", "caveat"),
            "summary": str(notebook_data.get("summary", ""))[:6000],
            "plainEnglishSummary": str(notebook_data.get("plainEnglishSummary", ""))[:6000],
            "keyTakeaways": list(notebook_data.get("keyTakeaways", []))[:15],
            "sections": list(notebook_data.get("sections", []))[:40],
            "concepts": list(notebook_data.get("concepts", []))[:25],
            "annotations": list(notebook_data.get("annotations", []))[:50],
            "createdAt": now,
            "updatedAt": now,
        }
        if self._db:
            (
                self._db.collection("users")
                .document(self.user_id)
                .collection("notebooks")
                .document(notebook["id"])
                .set(notebook)
            )
        else:
            data = self._load_local()
            data["notebooks"].insert(0, notebook)
            self._save_local(data)
        return notebook

    def update_notebook(self, notebook_id: str, updates: dict[str, Any]) -> None:
        updates = {**updates, "updatedAt": time.time()}
        if self._db:
            (
                self._db.collection("users")
                .document(self.user_id)
                .collection("notebooks")
                .document(notebook_id)
                .update(updates)
            )
        else:
            data = self._load_local()
            for idx, nb in enumerate(data["notebooks"]):
                if nb.get("id") == notebook_id:
                    data["notebooks"][idx] = {**nb, **updates}
                    break
            self._save_local(data)

    def delete_notebook(self, notebook_id: str) -> None:
        if self._db:
            (
                self._db.collection("users")
                .document(self.user_id)
                .collection("notebooks")
                .document(notebook_id)
                .delete()
            )
        else:
            data = self._load_local()
            data["notebooks"] = [
                nb for nb in data["notebooks"] if nb.get("id") != notebook_id
            ]
            self._save_local(data)
