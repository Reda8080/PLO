import time

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    db = tmp_path_factory.mktemp("db") / "test.db"
    settings = Settings(database_url=f"sqlite:///{db}", export_dir=str(db.parent / "exports"),
                        max_upload_mb=0.2, max_concurrent_runs=2, progress_throttle_ms=0)
    with TestClient(create_app(settings)) as c:
        yield c


def wait_run(client, run_id, path="runs", timeout=120):
    t0 = time.time()
    while time.time() - t0 < timeout:
        r = client.get(f"/api/v1/{path}/{run_id}").json()
        if r["status"] in ("completed", "failed", "cancelled"):
            return r
        time.sleep(0.2)
    raise AssertionError(f"{path} {run_id} did not finish")


def dataset_id(client, name_part):
    items = client.get("/api/v1/datasets").json()["items"]
    return next(d["id"] for d in items if name_part in d["name"].lower())
