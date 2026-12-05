from enum import StrEnum


class ConstraintCode(StrEnum):
    HC1 = "HC-1"   # no early departure / release
    HC2 = "HC-2"   # running time
    HC3 = "HC-3"   # dwell
    HC4 = "HC-4"   # same-direction headway on a link
    HC5 = "HC-5"   # opposing movements on single track
    HC6 = "HC-6"   # platform / bay exclusivity
    HC7 = "HC-7"   # assignment to a valid resource of the node
    HC8 = "HC-8"   # link capacity
    HC9 = "HC-9"   # intersection conflict-zone separation
    HC10 = "HC-10"  # ordering consistency (no overtaking inside a link)


DESCRIPTIONS: dict[str, str] = {
    "HC-1": "Departure not earlier than release time and planned departure",
    "HC-2": "Arrival not earlier than departure plus minimum running time",
    "HC-3": "Departure not earlier than arrival plus minimum dwell",
    "HC-4": "Minimum headway between same-direction vehicles on a link (entry and exit)",
    "HC-5": "No opposing movements on a single-track link (with clearance time)",
    "HC-6": "Platform / bay exclusivity with minimum separation",
    "HC-7": "Each stop assigned to exactly one valid resource of its node",
    "HC-8": "Simultaneous same-direction vehicles on a link within capacity",
    "HC-9": "Intersection conflict-zone separation (inter-green)",
    "HC-10": "Vehicles keep their order inside a link (no overtaking)",
}
