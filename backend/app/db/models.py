"""SQLAlchemy models. MVP note (ADR-011): network and dataset contents are stored as validated
JSON documents (the dataset file format) instead of one table per element."""

from __future__ import annotations

from datetime import UTC, datetime

from sqlalchemy import JSON, Boolean, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


def _now() -> datetime:
    return datetime.now(UTC)


class NetworkRow(Base):
    __tablename__ = "networks"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    mode: Mapped[str] = mapped_column(String(20), index=True)
    description: Mapped[str] = mapped_column(Text, default="")
    content: Mapped[dict] = mapped_column(JSON)  # {nodes, links, resources}
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    datasets: Mapped[list[DatasetRow]] = relationship(back_populates="network")


class DatasetRow(Base):
    __tablename__ = "datasets"
    id: Mapped[int] = mapped_column(primary_key=True)
    network_id: Mapped[int] = mapped_column(ForeignKey("networks.id"), index=True)
    name: Mapped[str] = mapped_column(String(200))
    mode: Mapped[str] = mapped_column(String(20), index=True)
    source: Mapped[str] = mapped_column(String(20))  # generated | imported | manual
    description: Mapped[str] = mapped_column(Text, default="")
    synthetic: Mapped[bool] = mapped_column(Boolean, default=False)
    horizon_s: Mapped[float] = mapped_column(Float)
    rules: Mapped[dict] = mapped_column(JSON)
    content: Mapped[dict] = mapped_column(JSON)  # {vehicle_types, vehicles, time_of_day_factors}
    generator_params: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    n_vehicles: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    network: Mapped[NetworkRow] = relationship(back_populates="datasets")
    runs: Mapped[list[RunRow]] = relationship(back_populates="dataset")


class RunRow(Base):
    __tablename__ = "runs"
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    dataset_id: Mapped[int] = mapped_column(ForeignKey("datasets.id"), index=True)
    algorithm: Mapped[str] = mapped_column(String(20), index=True)
    params: Mapped[dict] = mapped_column(JSON)
    objectives: Mapped[dict] = mapped_column(JSON)
    seed: Mapped[int] = mapped_column(Integer)
    infeasible_policy: Mapped[str] = mapped_column(String(10), default="repair")
    status: Mapped[str] = mapped_column(String(20), index=True, default="queued")
    progress: Mapped[float] = mapped_column(Float, default=0.0)
    label: Mapped[str | None] = mapped_column(String(200), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    runtime_s: Mapped[float | None] = mapped_column(Float, nullable=True)
    evals: Mapped[int | None] = mapped_column(Integer, nullable=True)
    iterations: Mapped[int | None] = mapped_column(Integer, nullable=True)
    error: Mapped[str | None] = mapped_column(Text, nullable=True)
    engine_version: Mapped[str] = mapped_column(String(20))
    objective_names: Mapped[list | None] = mapped_column(JSON, nullable=True)
    reference_objectives: Mapped[dict | None] = mapped_column(JSON, nullable=True)  # FCFS values
    hypervolume: Mapped[float | None] = mapped_column(Float, nullable=True)
    convergence: Mapped[list | None] = mapped_column(JSON, nullable=True)
    summary: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    dataset: Mapped[DatasetRow] = relationship(back_populates="runs")
    solutions: Mapped[list[SolutionRow]] = relationship(back_populates="run", cascade="all, delete-orphan")


class SolutionRow(Base):
    __tablename__ = "solutions"
    id: Mapped[int] = mapped_column(primary_key=True)
    run_id: Mapped[str] = mapped_column(ForeignKey("runs.id", ondelete="CASCADE"), index=True)
    rank: Mapped[int] = mapped_column(Integer)  # 0 = best / knee
    is_pareto: Mapped[bool] = mapped_column(Boolean, default=False)
    f_time: Mapped[float] = mapped_column(Float)
    f_safety: Mapped[float] = mapped_column(Float)
    f_security: Mapped[float] = mapped_column(Float)
    feasible: Mapped[bool] = mapped_column(Boolean, default=True)
    repaired: Mapped[bool] = mapped_column(Boolean, default=False)
    keys: Mapped[list] = mapped_column(JSON)
    metrics: Mapped[dict] = mapped_column(JSON)
    run: Mapped[RunRow] = relationship(back_populates="solutions")
    entries: Mapped[list[ScheduleEntryRow]] = relationship(cascade="all, delete-orphan")
    violations: Mapped[list[ViolationRow]] = relationship(cascade="all, delete-orphan")


class ScheduleEntryRow(Base):
    __tablename__ = "schedule_entries"
    id: Mapped[int] = mapped_column(primary_key=True)
    solution_id: Mapped[int] = mapped_column(ForeignKey("solutions.id", ondelete="CASCADE"), index=True)
    vehicle: Mapped[str] = mapped_column(String(40))
    vehicle_type: Mapped[str] = mapped_column(String(40))
    stop_seq: Mapped[int] = mapped_column(Integer)
    node: Mapped[str] = mapped_column(String(40))
    resource: Mapped[str] = mapped_column(String(60))
    link: Mapped[str | None] = mapped_column(String(60), nullable=True)
    arrival_s: Mapped[float] = mapped_column(Float)
    departure_s: Mapped[float] = mapped_column(Float)
    delay_s: Mapped[float] = mapped_column(Float)


class ViolationRow(Base):
    __tablename__ = "violations"
    id: Mapped[int] = mapped_column(primary_key=True)
    solution_id: Mapped[int] = mapped_column(ForeignKey("solutions.id", ondelete="CASCADE"), index=True)
    code: Mapped[str] = mapped_column(String(10))
    vehicles: Mapped[list] = mapped_column(JSON)
    resource: Mapped[str | None] = mapped_column(String(60), nullable=True)
    time_s: Mapped[float] = mapped_column(Float)
    magnitude_s: Mapped[float] = mapped_column(Float)
    message: Mapped[str] = mapped_column(Text)


class SimulationRow(Base):
    __tablename__ = "simulations"
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    solution_id: Mapped[int] = mapped_column(ForeignKey("solutions.id", ondelete="CASCADE"), index=True)
    params: Mapped[dict] = mapped_column(JSON)
    seed: Mapped[int] = mapped_column(Integer)
    replications: Mapped[int] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(20), default="queued")
    metrics: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    per_vehicle: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    trace: Mapped[list | None] = mapped_column(JSON, nullable=True)
    error: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class BenchmarkRow(Base):
    __tablename__ = "benchmarks"
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    dataset_ids: Mapped[list] = mapped_column(JSON)
    algorithms: Mapped[list] = mapped_column(JSON)
    repetitions: Mapped[int] = mapped_column(Integer)
    max_evals: Mapped[int] = mapped_column(Integer)
    base_seed: Mapped[int] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(20), default="queued")
    progress: Mapped[float] = mapped_column(Float, default=0.0)
    summary: Mapped[list | None] = mapped_column(JSON, nullable=True)
    stats: Mapped[list | None] = mapped_column(JSON, nullable=True)
    results: Mapped[list | None] = mapped_column(JSON, nullable=True)
    error: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
