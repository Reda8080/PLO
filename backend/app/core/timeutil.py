import math


def parse_time(value: float | int | str | None) -> float | None:
    """Accept seconds (number or numeric string) or 'HH:MM[:SS]'."""
    if value is None or value == "":
        return None
    if isinstance(value, (int, float)):
        if isinstance(value, float) and math.isnan(value):
            return None
        return float(value)
    s = str(value).strip()
    if ":" in s:
        parts = [float(p) for p in s.split(":")]
        if len(parts) == 2:
            parts.append(0.0)
        if len(parts) != 3:
            raise ValueError(f"invalid time '{value}'")
        h, m, sec = parts
        return h * 3600 + m * 60 + sec
    return float(s)


def fmt_time(seconds: float | None) -> str:
    if seconds is None:
        return ""
    s = int(round(seconds))
    return f"{s // 3600:02d}:{(s % 3600) // 60:02d}:{s % 60:02d}"
