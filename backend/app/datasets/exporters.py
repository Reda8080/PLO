from __future__ import annotations

import io
import json
import zipfile

import pandas as pd

from app.datasets.schemas_io import DatasetFile


def dump_json(ds: DatasetFile) -> str:
    return json.dumps(ds.model_dump(mode="json"), indent=2)


def dump_csv_bundle(ds: DatasetFile) -> bytes:
    d = ds.model_dump(mode="json")
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        meta = {k: v for k, v in d.items() if k not in ("network", "vehicle_types", "vehicles")}
        zf.writestr("meta.json", json.dumps(meta, indent=2))
        zf.writestr("nodes.csv", pd.DataFrame(d["network"]["nodes"]).to_csv(index=False))
        zf.writestr("links.csv", pd.DataFrame(d["network"]["links"]).to_csv(index=False))
        zf.writestr("resources.csv", pd.DataFrame(d["network"]["resources"]).to_csv(index=False))
        zf.writestr("vehicle_types.csv", pd.DataFrame(d["vehicle_types"]).to_csv(index=False))
        zf.writestr("vehicles.csv", pd.DataFrame([{k: v for k, v in x.items() if k != "route"} for x in d["vehicles"]]).to_csv(index=False))
        rows = [{"vehicle": v["code"], "seq": i, **s} for v in d["vehicles"] for i, s in enumerate(v["route"])]
        zf.writestr("route_stops.csv", pd.DataFrame(rows).to_csv(index=False))
    return buf.getvalue()
