"""Descriptive statistics and paired Wilcoxon signed-rank tests."""

from __future__ import annotations

import numpy as np
import pandas as pd
from scipy.stats import wilcoxon

METRICS = ["f_time", "f_safety", "f_security", "total_weighted_delay_s", "avg_delay_s", "max_delay_s",
           "punctuality_pct", "runtime_s", "utilization_mean", "safety_compliance_pct", "n_violations"]


def summarize(rows: list[dict]) -> pd.DataFrame:
    df = pd.DataFrame(rows)
    cols = [c for c in METRICS if c in df]
    g = df.groupby(["dataset", "algorithm"])[cols]
    out = g.agg(["mean", "std", "median", "min"])
    out.columns = [f"{a}_{b}" for a, b in out.columns]
    return out.reset_index()


def wilcoxon_table(rows: list[dict], reference: str = "dhho", metric: str = "f_time") -> pd.DataFrame:
    df = pd.DataFrame(rows)
    out = []
    for ds, sub in df.groupby("dataset"):
        ref = sub[sub.algorithm == reference].sort_values("seed")
        if ref.empty:
            continue
        for alg in sorted(set(sub.algorithm) - {reference}):
            other = sub[sub.algorithm == alg].sort_values("seed")
            a, b = ref[metric].to_numpy(), other[metric].to_numpy()
            n = min(len(a), len(b))
            a, b = a[:n], b[:n]
            wins = int(np.sum(a < b - 1e-9))
            losses = int(np.sum(a > b + 1e-9))
            p = float("nan")
            if n >= 2 and np.any(np.abs(a - b) > 1e-9):
                p = float(wilcoxon(a, b, zero_method="zsplit").pvalue)
            out.append({"dataset": ds, "reference": reference, "versus": alg, "metric": metric, "n": n,
                        "wins": wins, "ties": n - wins - losses, "losses": losses, "p_value": p,
                        "significant_0.05": bool(p < 0.05) if p == p else False,
                        "mean_ref": float(a.mean()), "mean_other": float(b.mean())})
    return pd.DataFrame(out)
