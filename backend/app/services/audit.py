"""Safety audit of the persisted results (Phase 16).

Re-validates every stored schedule of every completed run with the independent
ScheduleValidator. Lives in services/ (not safety/) because it reads the database:
the engine packages must not import the persistence layer (architecture rule).

Usage:  python -m app.services.audit [--database-url sqlite:///path.db]
"""

from __future__ import annotations

import argparse
import json
import sys

from sqlalchemy import select

from app.db.models import RunRow, SolutionRow
from app.db.session import init_engine, session_factory
from app.safety.validator import ScheduleValidator
from app.services.dataset_service import build_instance
from app.services.result_service import load_schedule


def audit_database() -> dict:
    checked_solutions = checked_constraints = 0
    failures: list[dict] = []
    with session_factory()() as db:
        runs = db.scalars(select(RunRow).where(RunRow.status == "completed")).all()
        for run in runs:
            inst = build_instance(db, run.dataset_id)
            validator = ScheduleValidator(inst)
            for sol in db.scalars(select(SolutionRow).where(SolutionRow.run_id == run.id)):
                rep = validator.report(load_schedule(db, sol.id, inst))
                checked_solutions += 1
                checked_constraints += rep.checked
                if not rep.feasible:
                    failures.append({"run_id": run.id, "solution_id": sol.id,
                                     "violations": [v.code for v in rep.violations][:20]})
        return {"runs": len(runs), "solutions": checked_solutions, "constraints_checked": checked_constraints,
                "violations": len(failures), "failures": failures, "ok": not failures}


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--database-url", default=None)
    args = ap.parse_args(argv)
    if args.database_url:
        init_engine(args.database_url)
    else:
        from app.config import get_settings
        init_engine(get_settings().database_url)
    result = audit_database()
    print(json.dumps(result, indent=2))
    return 0 if result["ok"] else 1


if __name__ == "__main__":
    sys.exit(main())
