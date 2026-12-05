import io
import json
import zipfile

from app.db.models import ViolationRow
from app.db.session import session_factory
from tests.api.conftest import dataset_id, wait_run
from tests.conftest import SAMPLES

FAST = {"population": 10, "iterations": 20, "max_evals": 400}


def test_health_and_algorithms(client):
    h = client.get("/api/v1/health")
    assert h.status_code == 200 and h.json()["status"] == "ok"
    assert "x-request-id" in h.headers
    algs = {a["name"] for a in client.get("/api/v1/algorithms").json()}
    assert {"fcfs", "hho", "dhho", "mohho", "ga"} <= algs
    assert "properties" in client.get("/api/v1/algorithms/dhho/schema").json()


def test_error_envelope(client):
    r = client.get("/api/v1/runs/does-not-exist")
    assert r.status_code == 404
    err = r.json()["error"]
    assert err["code"] and err["message"] and "request_id" in err
    r = client.post("/api/v1/runs", json={"dataset_id": "x"})
    assert r.status_code == 422 and r.json()["error"]["code"]


def test_samples_seeded(client):
    items = client.get("/api/v1/datasets").json()["items"]
    assert len(items) >= 6
    assert client.get("/api/v1/networks").json()["items"]


def test_network_crud(client):
    net = {"name": "T-net", "mode": "railway",
           "nodes": [{"code": "A", "name": "A", "kind": "station"}, {"code": "B", "name": "B", "kind": "station"}],
           "links": [{"code": "AB", "from_node": "A", "to_node": "B", "length_m": 5000, "single_track": True}],
           "resources": [{"code": "A1", "kind": "platform", "node": "A"}, {"code": "B1", "kind": "platform", "node": "B"}]}
    r = client.post("/api/v1/networks", json=net)
    assert r.status_code == 201, r.text
    nid = r.json()["id"]
    assert client.get(f"/api/v1/networks/{nid}").json()["name"] == "T-net"
    g = client.get(f"/api/v1/networks/{nid}/graph").json()
    assert len(g["nodes"]) == 2 and len(g["edges"]) == 1
    bad = {**net, "links": [{"code": "AX", "from_node": "A", "to_node": "X", "length_m": 10}]}
    assert client.post("/api/v1/networks", json=bad).status_code in (400, 422)
    net["name"] = "T-net-2"
    assert client.put(f"/api/v1/networks/{nid}", json=net).json()["name"] == "T-net-2"
    # dataset on it
    ds = {"name": "T-ds", "network_id": nid,
          "vehicle_types": [{"code": "T", "name": "T", "speed_mps": 30}],
          "vehicles": [{"code": "t1", "type": "T", "release_s": 0,
                        "route": [{"node": "A", "planned_departure_s": 0}, {"node": "B", "planned_arrival_s": 300}]},
                       {"code": "t2", "type": "T", "release_s": 0,
                        "route": [{"node": "B", "planned_departure_s": 0}, {"node": "A", "planned_arrival_s": 300}]}]}
    r = client.post("/api/v1/datasets", json=ds)
    assert r.status_code == 201, r.text
    did = r.json()["id"]
    assert client.get(f"/api/v1/datasets/{did}/validate").json()["valid"]
    assert client.delete(f"/api/v1/networks/{nid}").status_code == 409  # still referenced
    assert client.delete(f"/api/v1/datasets/{did}").status_code == 204
    assert client.delete(f"/api/v1/networks/{nid}").status_code == 204
    assert client.get(f"/api/v1/networks/{nid}").status_code == 404


def test_generate_and_import(client):
    r = client.post("/api/v1/datasets/generate", json={"mode": "urban", "size": "tiny", "seed": 3})
    assert r.status_code == 201 and r.json()["mode"] == "urban"
    content = (SAMPLES / "railway_small.json").read_bytes()
    data = json.loads(content)
    data["name"] = "Imported JSON"
    r = client.post("/api/v1/datasets/import", files={"file": ("x.json", json.dumps(data), "application/json")})
    assert r.status_code == 201, r.text
    zbytes = (SAMPLES / "railway_small_csv.zip").read_bytes()
    r = client.post("/api/v1/datasets/import", files={"file": ("x.zip", zbytes, "application/zip")})
    assert r.status_code == 201, r.text
    big = b"{" + b" " * 300_000 + b"}"
    assert client.post("/api/v1/datasets/import", files={"file": ("big.json", big, "application/json")}).status_code == 413
    r = client.post("/api/v1/datasets/import", files={"file": ("bad.json", b"{nope", "application/json")})
    assert r.status_code in (400, 422)


def test_run_lifecycle_ws_and_results(client):
    did = dataset_id(client, "railway small")
    r = client.post("/api/v1/runs", json={"dataset_id": did, "algorithm": "dhho", "params": FAST, "seed": 1})
    assert r.status_code == 202, r.text
    rid = r.json()["id"]
    events = []
    with client.websocket_connect(f"/ws/runs/{rid}") as ws:
        while True:
            ev = json.loads(ws.receive_text())
            events.append(ev)
            if ev["type"] in ("completed", "failed", "cancelled"):
                break
    assert events[-1]["type"] == "completed", events[-1]
    run = wait_run(client, rid)
    assert run["status"] == "completed" and run["progress"] == 1.0
    sched = client.get(f"/api/v1/runs/{rid}/schedule").json()
    assert sched["entries"] and sched["solution"]["metrics"]["safety_compliance_pct"] == 100.0
    assert client.get(f"/api/v1/runs/{rid}/convergence").json()
    sols = client.get(f"/api/v1/runs/{rid}/solutions").json()
    assert sols and client.get(f"/api/v1/runs/{rid}/solutions/{sols[0]['id']}/violations").json() == []
    # SSE on terminal run
    sse = client.get(f"/api/v1/runs/{rid}/events")
    assert "completed" in sse.text
    # export
    z = client.get(f"/api/v1/export/runs/{rid}?format=csv")
    assert z.status_code == 200
    names = zipfile.ZipFile(io.BytesIO(z.content)).namelist()
    assert any(n.startswith("schedule") for n in names)
    j = client.get(f"/api/v1/export/runs/{rid}?format=json").json()
    assert j["run"]["run_id"] == rid
    # safety assess
    a = client.post("/api/v1/safety/assess", json={"dataset_id": did, "solution_id": sols[0]["id"]}).json()
    assert a["feasible"] and a["metric_basis"] == "model-based"
    # tampered schedule is detected
    bad = [dict(e) for e in sched["entries"]]
    bad[1]["arrival_s"] = bad[0]["departure_s"]
    a = client.post("/api/v1/safety/assess", json={"dataset_id": did, "schedule": bad}).json()
    assert not a["feasible"] and a["violations"]


def test_mohho_pareto_and_compare(client):
    did = dataset_id(client, "urban small")
    body = {"dataset_id": did, "algorithm": "mohho", "params": FAST, "seed": 2,
            "objectives": {"time": {}, "safety": {"enabled": True}, "security": {"enabled": True}, "strategy": "pareto"}}
    rid = client.post("/api/v1/runs", json=body).json()["id"]
    fcfs = client.post("/api/v1/runs", json={"dataset_id": did, "algorithm": "fcfs", "seed": 2}).json()["id"]
    assert wait_run(client, rid)["status"] == "completed"
    assert wait_run(client, fcfs)["status"] == "completed"
    p = client.get(f"/api/v1/runs/{rid}/pareto").json()
    assert len(p["points"]) >= 2 and p["objectives"] == ["time", "safety", "security"]
    c = client.get(f"/api/v1/compare?run_ids={fcfs},{rid}")
    assert c.status_code == 200 and len(c.json()["runs"]) == 2


def test_cancel_run(client):
    did = dataset_id(client, "railway medium")
    rid = client.post("/api/v1/runs", json={"dataset_id": did, "algorithm": "dhho",
                                            "params": {"population": 30, "iterations": 5000, "max_evals": 10**6,
                                                       "time_limit_s": 120}}).json()["id"]
    assert client.post(f"/api/v1/runs/{rid}/cancel").status_code == 202
    assert wait_run(client, rid)["status"] == "cancelled"


def test_simulation(client):
    did = dataset_id(client, "railway small")
    rid = client.post("/api/v1/runs", json={"dataset_id": did, "algorithm": "fcfs"}).json()["id"]
    wait_run(client, rid)
    sol = client.get(f"/api/v1/runs/{rid}/solutions").json()[0]["id"]
    r = client.post("/api/v1/simulations", json={"solution_id": sol, "replications": 5, "seed": 1})
    assert r.status_code == 202, r.text
    s = wait_run(client, r.json()["id"], "simulations")
    assert s["status"] == "completed" and s["metrics"]["mean_weighted_delay_s"] >= 0


def test_benchmark_and_dashboard(client):
    did = dataset_id(client, "railway small")
    r = client.post("/api/v1/benchmarks", json={"dataset_ids": [did], "algorithms": ["fcfs", "dhho"],
                                                "repetitions": 2, "max_evals": 200})
    assert r.status_code == 202, r.text
    b = wait_run(client, r.json()["id"], "benchmarks", timeout=300)
    assert b["status"] == "completed"
    assert client.get(f"/api/v1/export/benchmarks/{b['id']}?format=csv").status_code == 200
    d = client.get("/api/v1/dashboard/summary").json()
    assert d["counts"]["runs"] >= 1


def test_no_stored_violation(client):
    """AC: no persisted solution of a completed run carries a hard-constraint violation."""
    with session_factory()() as db:
        assert db.query(ViolationRow).count() == 0
