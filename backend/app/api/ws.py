import json

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.db.models import BenchmarkRow, RunRow
from app.db.session import session_factory

router = APIRouter()
TERMINAL = ("completed", "cancelled", "failed")


@router.websocket("/ws/runs/{run_id}")
async def run_ws(ws: WebSocket, run_id: str):
    await ws.accept()
    with session_factory()() as db:
        row = db.get(RunRow, run_id) or db.get(BenchmarkRow, run_id)
        status = row.status if row else None
    if status is None:
        await ws.close(code=4404)
        return
    if status in TERMINAL:
        await ws.send_text(json.dumps({"type": status, "run_id": run_id}))
        await ws.close()
        return
    bus = ws.app.state.bus
    q = bus.subscribe(run_id)
    try:
        last = bus.last(run_id)
        if last:
            await ws.send_text(json.dumps(last, default=str))
        while True:
            ev = await q.get()
            await ws.send_text(json.dumps(ev, default=str))
            if ev.get("type") in TERMINAL:
                break
        await ws.close()
    except WebSocketDisconnect:
        pass
    finally:
        bus.unsubscribe(run_id, q)
