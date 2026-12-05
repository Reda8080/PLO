import hashlib
import json

import pytest

from app.datasets.exporters import dump_csv_bundle, dump_json
from app.datasets.generator import GeneratorParams, generate
from app.datasets.importers import load_json, load_zip, to_instance
from app.exceptions import DatasetFormatError
from tests.conftest import SAMPLES


@pytest.mark.parametrize("mode", ["railway", "urban"])
def test_generator_deterministic(mode):
    a = dump_json(generate(GeneratorParams(mode=mode, size="small", seed=9)))
    b = dump_json(generate(GeneratorParams(mode=mode, size="small", seed=9)))
    c = dump_json(generate(GeneratorParams(mode=mode, size="small", seed=10)))
    assert hashlib.sha1(a.encode()).digest() == hashlib.sha1(b.encode()).digest()
    assert a != c


@pytest.mark.parametrize("mode", ["railway", "urban"])
def test_generated_plan_is_feasible_without_perturbation(mode):
    from app.scheduling.problem import SchedulingProblem
    inst, _ = to_instance(generate(GeneratorParams(mode=mode, size="small", perturbation="none", seed=1)))
    p = SchedulingProblem(inst)
    assert p.reference[0] == 0.0  # the planned timetable is reproduced exactly


def test_all_samples_load():
    files = sorted(SAMPLES.glob("*.json"))
    assert len(files) >= 7
    for f in files:
        inst, _ = to_instance(load_json(f))
        assert inst.vehicles


def test_json_roundtrip():
    ds = load_json(SAMPLES / "railway_small.json")
    again = load_json(json.loads(dump_json(ds)))
    assert again.model_dump() == ds.model_dump()


def test_csv_bundle_roundtrip():
    ds = load_json(SAMPLES / "urban_small.json")
    back = load_zip(dump_csv_bundle(ds))
    a, b = to_instance(ds)[0], to_instance(back)[0]
    assert [v.id for v in a.vehicles] == [v.id for v in b.vehicles]
    assert a.vehicles[0].route == b.vehicles[0].route


def test_shipped_csv_zip_loads():
    ds = load_zip((SAMPLES / "railway_small_csv.zip").read_bytes())
    assert len(ds.vehicles) == 16


def test_invalid_dataset_errors():
    data = json.loads((SAMPLES / "railway_tiny_milp.json").read_text())
    data["vehicles"][0]["route"][1]["node"] = "NOPE"
    with pytest.raises(DatasetFormatError):
        to_instance(load_json(data))
    with pytest.raises(DatasetFormatError):
        load_json(b"{not json")
    data = json.loads((SAMPLES / "railway_tiny_milp.json").read_text())
    data["vehicles"][0]["route"][0]["planned_departure_s"] = "25:61:xx"
    with pytest.raises(DatasetFormatError):
        load_json(data)


def test_hhmm_times_accepted():
    data = json.loads((SAMPLES / "railway_tiny_milp.json").read_text())
    data["vehicles"][0]["route"][0]["planned_departure_s"] = "00:10:00"
    ds = load_json(data)
    assert ds.vehicles[0].route[0].planned_departure_s == 600


def test_bad_zip():
    with pytest.raises(DatasetFormatError):
        load_zip(b"PK-not-a-zip")
