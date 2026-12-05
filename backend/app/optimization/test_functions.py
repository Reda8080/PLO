"""Continuous benchmark functions used to validate standard HHO (not pytest tests)."""

import numpy as np


def sphere(x: np.ndarray) -> float:
    return float(np.sum(x * x))


def rastrigin(x: np.ndarray) -> float:
    return float(10 * len(x) + np.sum(x * x - 10 * np.cos(2 * np.pi * x)))


def rosenbrock(x: np.ndarray) -> float:
    return float(np.sum(100 * (x[1:] - x[:-1] ** 2) ** 2 + (1 - x[:-1]) ** 2))


def ackley(x: np.ndarray) -> float:
    n = len(x)
    return float(-20 * np.exp(-0.2 * np.sqrt(np.sum(x * x) / n)) - np.exp(np.sum(np.cos(2 * np.pi * x)) / n) + 20 + np.e)


FUNCTIONS = {"sphere": (sphere, -100, 100), "rastrigin": (rastrigin, -5.12, 5.12),
             "rosenbrock": (rosenbrock, -30, 30), "ackley": (ackley, -32, 32)}
