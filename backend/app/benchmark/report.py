"""Markdown + figure report for a benchmark run."""

from __future__ import annotations

from pathlib import Path

import pandas as pd

from app.benchmark.stats import summarize, wilcoxon_table


def render_report(rows: list[dict], out_dir: str | Path, title: str = "Benchmark report") -> Path:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    out = Path(out_dir)
    (out / "figures").mkdir(parents=True, exist_ok=True)
    df = pd.DataFrame(rows)
    df.drop(columns=["convergence", "utilization"], errors="ignore").to_csv(out / "raw.csv", index=False)
    summ = summarize(rows)
    summ.to_csv(out / "summary.csv", index=False)
    stats = wilcoxon_table(rows)
    stats.to_csv(out / "stats.csv", index=False)
    lines = [f"# {title}", "", "> All safety / security values are **model-based** indicators (simulated data).", ""]
    for ds, sub in df.groupby("dataset"):
        safe = ds.replace(" ", "_").replace("(", "").replace(")", "").replace(",", "")
        fig, ax = plt.subplots(figsize=(6, 3.5))
        algs = list(dict.fromkeys(sub.algorithm))
        ax.boxplot([sub[sub.algorithm == a]["f_time"] for a in algs], tick_labels=algs)
        ax.set_ylabel("f1 time objective")
        ax.set_title(ds, fontsize=9)
        fig.tight_layout()
        fig.savefig(out / "figures" / f"box_{safe}.png", dpi=120)
        plt.close(fig)
        fig, ax = plt.subplots(figsize=(6, 3.5))
        for a in algs:
            conv = [c for c in sub[sub.algorithm == a]["convergence"] if c]
            if conv:
                L = min(len(c) for c in conv)
                mean = pd.DataFrame([c[:L] for c in conv]).mean()
                ax.plot(range(1, L + 1), mean, label=a)
        ax.set_xlabel("iteration")
        ax.set_ylabel("best scalar objective")
        ax.legend()
        fig.tight_layout()
        fig.savefig(out / "figures" / f"conv_{safe}.png", dpi=120)
        plt.close(fig)
        lines += [f"## {ds}", "", "| algorithm | f1 mean | f1 std | avg delay (s) | punctuality % | runtime (s) | utilization | safety compliance % | violations |",
                  "|---|---|---|---|---|---|---|---|---|"]
        for a in algs:
            s = sub[sub.algorithm == a]
            lines.append(f"| {a} | {s.f_time.mean():.1f} | {s.f_time.std():.1f} | {s.avg_delay_s.mean():.1f} | "
                         f"{s.punctuality_pct.mean():.1f} | {s.runtime_s.mean():.2f} | {s.utilization_mean.mean():.3f} | "
                         f"{s.safety_compliance_pct.mean():.2f} | {int(s.n_violations.sum())} |")
        st = stats[stats.dataset == ds] if not stats.empty else stats
        if not st.empty:
            lines += ["", "Wilcoxon signed-rank (DHHO vs other, f1, paired by seed):", "",
                      "| versus | wins | ties | losses | p-value |", "|---|---|---|---|---|"]
            for _, r in st.iterrows():
                lines.append(f"| {r.versus} | {r.wins} | {r.ties} | {r.losses} | {r.p_value:.3g} |")
        lines += ["", f"![boxplot](figures/box_{safe}.png) ![convergence](figures/conv_{safe}.png)", ""]
    path = out / "report.md"
    path.write_text("\n".join(lines), encoding="utf-8")
    return path
