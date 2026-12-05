from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, Field

from app.core.enums import Mode
from app.datasets.schemas_io import LinkIO, NodeIO, ResourceIO
from app.schemas.common import ApiModel


class NetworkIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    mode: Mode
    description: str = ""
    nodes: list[NodeIO] = Field(min_length=2)
    links: list[LinkIO] = Field(min_length=1)
    resources: list[ResourceIO] = []


class NetworkSummary(ApiModel):
    id: int
    name: str
    mode: Mode
    description: str
    n_nodes: int
    n_links: int
    n_datasets: int
    created_at: datetime


class NetworkOut(NetworkSummary):
    nodes: list[NodeIO]
    links: list[LinkIO]
    resources: list[ResourceIO]


class GraphNode(BaseModel):
    id: str
    label: str
    kind: str
    x: float
    y: float
    lat: float | None = None
    lon: float | None = None
    security_risk: float
    resources: list[str]


class GraphEdge(BaseModel):
    id: str
    source: str
    target: str
    single_track: bool
    length_m: float
    capacity: int
    headway_s: float
    safety_risk: float
    security_risk: float


class GraphOut(BaseModel):
    network_id: int
    mode: Mode
    nodes: list[GraphNode]
    edges: list[GraphEdge]
