from __future__ import annotations

import json
import os
import re
import threading
from pathlib import Path
from typing import Any, Protocol

from gridfs import GridFSBucket
from pymongo import MongoClient

BACKEND_DIR = Path(__file__).resolve().parent


class DocumentStore(Protocol):
    backend: str

    def list_documents(self) -> list[dict[str, Any]]: ...

    def get_document(self, document_id: str) -> dict[str, Any] | None: ...

    def delete_document(self, document_id: str) -> bool: ...

    def save_upload(self, document: dict[str, Any], filename: str, content: bytes) -> None: ...

    def record_activity(self, event: dict[str, Any]) -> None: ...

    def list_activity(self, limit: int = 100) -> list[dict[str, Any]]: ...

    def health_check(self) -> None: ...


class FileDocumentStore:
    """Persistent local development store; set MONGODB_URI to use MongoDB."""

    backend = "file-development"

    def __init__(self, directory: Path) -> None:
        self.directory = directory
        self.upload_directory = directory / "uploads"
        self.document_file = directory / "documents.json"
        self.activity_file = directory / "activity.json"
        self._lock = threading.RLock()
        self.upload_directory.mkdir(parents=True, exist_ok=True)
        if not self.document_file.exists():
            self._write_documents([])
        if not self.activity_file.exists():
            self._write_activities([])

    def _write_documents(self, documents: list[dict[str, Any]]) -> None:
        temporary_file = self.document_file.with_suffix(".tmp")
        temporary_file.write_text(json.dumps(documents, ensure_ascii=False, indent=2), encoding="utf-8")
        temporary_file.replace(self.document_file)

    def _write_activities(self, events: list[dict[str, Any]]) -> None:
        temporary_file = self.activity_file.with_suffix(".tmp")
        temporary_file.write_text(json.dumps(events, ensure_ascii=False, indent=2), encoding="utf-8")
        temporary_file.replace(self.activity_file)

    def record_activity(self, event: dict[str, Any]) -> None:
        with self._lock:
            events = json.loads(self.activity_file.read_text(encoding="utf-8"))
            events.append(event)
            self._write_activities(events[-1000:])

    def list_activity(self, limit: int = 100) -> list[dict[str, Any]]:
        with self._lock:
            events = json.loads(self.activity_file.read_text(encoding="utf-8"))
            return list(reversed(events[-max(1, min(limit, 1000)):]))

    def list_documents(self) -> list[dict[str, Any]]:
        with self._lock:
            return json.loads(self.document_file.read_text(encoding="utf-8"))

    def get_document(self, document_id: str) -> dict[str, Any] | None:
        return next((item for item in self.list_documents() if item.get("id") == document_id), None)

    def delete_document(self, document_id: str) -> bool:
        with self._lock:
            documents = self.list_documents()
            document = next((item for item in documents if item.get("id") == document_id), None)
            if document is None:
                return False
            self._write_documents([item for item in documents if item.get("id") != document_id])
            source_file = document.get("sourceFile")
            if source_file:
                stored_file = self.upload_directory / Path(source_file).name
                stored_file.unlink(missing_ok=True)
            return True

    def save_upload(self, document: dict[str, Any], filename: str, content: bytes) -> None:
        safe_name = re.sub(r"[^A-Za-z0-9._-]+", "_", Path(filename).name)[:120]
        stored_file = self.upload_directory / f"{document['id']}_{safe_name}"
        with self._lock:
            stored_file.write_bytes(content)
            documents = self.list_documents()
            documents.append({**document, "sourceFile": stored_file.name})
            self._write_documents(documents)

    def health_check(self) -> None:
        return None


class MongoDocumentStore:
    backend = "mongodb"

    def __init__(self, uri: str, database_name: str, collection_name: str) -> None:
        self.client = MongoClient(uri, serverSelectionTimeoutMS=3000)
        self.client.admin.command("ping")
        self.database = self.client[database_name]
        self.collection = self.database[collection_name]
        self.activity_collection = self.database[f"{collection_name}_activity"]
        self.files = GridFSBucket(self.database, bucket_name="legal_documents")

    def list_documents(self) -> list[dict[str, Any]]:
        return [
            {key: value for key, value in item.items() if key != "_id"}
            for item in self.collection.find({}, {"_id": 0}).sort("caseName", 1)
        ]

    def get_document(self, document_id: str) -> dict[str, Any] | None:
        return self.collection.find_one({"id": document_id}, {"_id": 0})

    def delete_document(self, document_id: str) -> bool:
        document = self.get_document(document_id)
        if document is None:
            return False
        self.collection.delete_one({"id": document_id})
        if document.get("fileId"):
            from bson import ObjectId

            self.files.delete(ObjectId(document["fileId"]))
        return True

    def save_upload(self, document: dict[str, Any], filename: str, content: bytes) -> None:
        file_id = self.files.upload_from_stream(filename, content, metadata={"documentId": document["id"]})
        self.collection.insert_one({**document, "fileId": str(file_id), "sourceFile": filename})

    def record_activity(self, event: dict[str, Any]) -> None:
        self.activity_collection.insert_one(event)

    def list_activity(self, limit: int = 100) -> list[dict[str, Any]]:
        return [
            {key: value for key, value in event.items() if key != "_id"}
            for event in self.activity_collection.find({}, {"_id": 0})
            .sort("occurredAt", -1)
            .limit(max(1, min(limit, 1000)))
        ]

    def health_check(self) -> None:
        self.client.admin.command("ping")


def create_document_store() -> DocumentStore:
    uri = os.getenv("MONGODB_URI")
    if uri:
        store = MongoDocumentStore(
            uri,
            os.getenv("MONGODB_DATABASE", "lexinsight"),
            os.getenv("MONGODB_COLLECTION", "legal_documents"),
        )
        return store

    data_directory = Path(os.getenv("DOCUMENT_DATA_DIR", BACKEND_DIR / "data"))
    return FileDocumentStore(data_directory)