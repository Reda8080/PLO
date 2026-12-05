#!/usr/bin/env bash
# Regenerate the shipped sample datasets (deterministic).
set -euo pipefail
cd "$(dirname "$0")/../backend"
G="python -m app.datasets.cli generate"
$G --mode railway --size tiny   --perturbation high   --seed 5  --n-vehicles 6 --name "Railway tiny (MILP validation)" -o ../data/samples/railway_tiny_milp.json
$G --mode railway --size small  --perturbation medium --seed 42 --name "Railway small – single-track section" -o ../data/samples/railway_small.json --csv ../data/samples/railway_small_csv.zip
$G --mode railway --size medium --perturbation medium --seed 42 --name "Railway medium – line with branch" -o ../data/samples/railway_medium.json
$G --mode urban   --size small  --perturbation medium --seed 42 --name "Urban small – 3x3 bus grid" -o ../data/samples/urban_small.json
$G --mode urban   --size medium --perturbation medium --seed 42 --name "Urban medium – 4x4 bus grid" -o ../data/samples/urban_medium.json
$G --mode railway --size medium --perturbation high   --seed 7  --n-vehicles 40 --name "Regional line – peak-hour disruption" -o ../data/samples/railway_regional_line.json
$G --mode urban   --size large  --perturbation high   --seed 7  --n-vehicles 60 --name "Urban corridor – 6x6 grid, 6 lines" -o ../data/samples/urban_corridor.json
