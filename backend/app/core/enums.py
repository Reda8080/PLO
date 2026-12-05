from enum import StrEnum


class Mode(StrEnum):
    RAILWAY = "railway"
    URBAN = "urban"


class NodeKind(StrEnum):
    STATION = "station"
    JUNCTION = "junction"
    STOP = "stop"
    INTERSECTION = "intersection"
    DEPOT = "depot"


class ResourceKind(StrEnum):
    LINK = "link"
    PLATFORM = "platform"
    BAY = "bay"
    CONFLICT_ZONE = "conflict_zone"
    THROUGH_TRACK = "through_track"


class RunStatus(StrEnum):
    QUEUED = "queued"
    RUNNING = "running"
    COMPLETED = "completed"
    CANCELLED = "cancelled"
    FAILED = "failed"
