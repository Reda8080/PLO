"""Exception hierarchy (Dev-Plan §13.1). Engine code raises these; the API maps them to HTTP."""


class HawkflowError(Exception):
    code = "internal_error"
    status = 500

    def __init__(self, message: str = "", details: list | None = None) -> None:
        super().__init__(message)
        self.message = message or self.code
        self.details = details or []


class ValidationError(HawkflowError):
    code, status = "validation_error", 422


class DatasetFormatError(ValidationError):
    code, status = "dataset_format_error", 400


class RouteConnectivityError(ValidationError):
    code, status = "route_not_connected", 422


class NotFoundError(HawkflowError):
    code, status = "not_found", 404


class ConflictError(HawkflowError):
    code, status = "conflict", 409


class CapacityError(HawkflowError):
    code, status = "queue_full", 429


class PayloadTooLargeError(HawkflowError):
    code, status = "payload_too_large", 413


class InfeasibleScheduleError(HawkflowError):
    code, status = "infeasible_schedule", 422


class OptimizationError(HawkflowError):
    code, status = "optimization_failed", 500


class SimulationError(HawkflowError):
    code, status = "simulation_failed", 500
