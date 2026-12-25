import os
import tempfile

import pytest
from fastapi.testclient import TestClient

# Point tests to an isolated temporary SQLite file before importing app
_tmp = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
_tmp.close()
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp.name.replace(os.sep, '/')}"
os.environ["SEED_DEMO_DATA"] = "true"

from app.main import app  # noqa: E402


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c
    try:
        os.unlink(_tmp.name)
    except OSError:
        pass


def test_health_and_seed(client: TestClient):
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"

    worlds = client.get("/api/worlds").json()
    assert len(worlds) >= 1
    assert worlds[0]["name"] == "Helios Drift"
    assert worlds[0]["stats"]["document_count"] == 8
    assert worlds[0]["stats"]["folder_count"] == 5


def test_world_crud_and_cascade(client: TestClient):
    created = client.post(
        "/api/worlds",
        json={"name": "Ashfall Basin", "genre": "Dark Fantasy", "description": "Volcanic valley", "accent_color": "amber"},
    )
    assert created.status_code == 201
    wid = created.json()["id"]

    updated = client.patch(f"/api/worlds/{wid}", json={"name": "Ashfall Reborn"})
    assert updated.status_code == 200
    assert updated.json()["name"] == "Ashfall Reborn"

    # Empty name rejected
    bad = client.post("/api/worlds", json={"name": "   "})
    assert bad.status_code == 422

    # Add folder + doc, then delete world
    f = client.post(f"/api/worlds/{wid}/folders", json={"name": "Citadels"}).json()
    d = client.post(f"/api/worlds/{wid}/documents", json={"title": "Cinder Keep", "doc_type": "location", "folder_id": f["id"]}).json()
    assert d["folder_id"] == f["id"]

    deleted = client.delete(f"/api/worlds/{wid}")
    assert deleted.status_code == 204
    assert client.get(f"/api/worlds/{wid}").status_code == 404
    assert client.get(f"/api/documents/{d['id']}").status_code == 404


def test_folder_nesting_cycle_guard_and_safe_delete(client: TestClient):
    wid = client.post("/api/worlds", json={"name": "Folder Test World"}).json()["id"]
    f1 = client.post(f"/api/worlds/{wid}/folders", json={"name": "Parent"}).json()
    f2 = client.post(f"/api/worlds/{wid}/folders", json={"name": "Child", "parent_folder_id": f1["id"]}).json()
    doc = client.post(
        f"/api/worlds/{wid}/documents",
        json={"title": "Nested Note", "doc_type": "note", "folder_id": f2["id"], "content": {"body": "one two three"}},
    ).json()

    # Cycle must be rejected (moving Parent into Child)
    cycle = client.patch(f"/api/folders/{f1['id']}", json={"parent_folder_id": f2["id"]})
    assert cycle.status_code == 400

    # Self-parent must be rejected
    self_move = client.patch(f"/api/folders/{f1['id']}", json={"parent_folder_id": f1["id"]})
    assert self_move.status_code == 400

    # Delete Parent -> Child reparents to root; doc remains in Child
    del_res = client.delete(f"/api/folders/{f1['id']}")
    assert del_res.status_code == 200
    assert del_res.json()["reparented_folders"] == 1

    # Delete Child -> doc reparents to root safely (not deleted!)
    del_child = client.delete(f"/api/folders/{f2['id']}")
    assert del_child.status_code == 200
    assert del_child.json()["reparented_documents"] == 1
    doc_after = client.get(f"/api/documents/{doc['id']}").json()
    assert doc_after["folder_id"] is None
    assert doc_after["word_count"] == 3

    client.delete(f"/api/worlds/{wid}")


def test_document_search_duplicate_and_preferences(client: TestClient):
    worlds = client.get("/api/worlds").json()
    wid = worlds[0]["id"]

    # Search hits title & content
    res = client.get(f"/api/worlds/{wid}/search", params={"q": "astrolabe"})
    assert res.status_code == 200
    titles = [d["title"] for d in res.json()["documents"]]
    assert "Nadia Solis" in titles
    assert "Glasshook Observatory" in titles

    # Create, edit, duplicate, delete
    created = client.post(
        f"/api/worlds/{wid}/documents",
        json={"title": "Temp Test Doc", "doc_type": "lore", "summary": "Short sum", "content": {"body": "Hello world forge"}},
    ).json()
    assert created["word_count"] == 5

    edited = client.patch(
        f"/api/documents/{created['id']}",
        json={"title": "Temp Test Doc Edited", "content": {"body": "Updated content words here now"}},
    ).json()
    assert edited["title"] == "Temp Test Doc Edited"
    assert edited["word_count"] == 7

    dup = client.post(f"/api/documents/{created['id']}/duplicate").json()
    assert dup["title"] == "Temp Test Doc Edited (Copy)"

    client.delete(f"/api/documents/{created['id']}")
    client.delete(f"/api/documents/{dup['id']}")

    # Preferences upsert & fetch
    put_pref = client.put(
        "/api/preferences/ui_settings",
        json={"value": {"font_scale": "lg", "editor_width": "wide", "sidebar_compact": True}},
    )
    assert put_pref.status_code == 200
    get_pref = client.get("/api/preferences").json()
    assert get_pref["ui_settings"]["font_scale"] == "lg"
