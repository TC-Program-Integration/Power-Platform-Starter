"""Helpers shared by the flow tests."""

from __future__ import annotations

import zipfile
from collections.abc import Mapping
from pathlib import Path
from typing import Any

from flowkit import Flow, Json, Solution, chain, check, http_request_trigger, load_flow

#: The flows/ folder.
FLOWS = Path(__file__).resolve().parents[1]


def get(value: object, *path: str | int) -> Any:
    """Walks nested dicts and lists, for example `get(block, "inputs", "columns", 0, "header")`."""
    current: Any = value
    for key in path:
        current = current[key]
    return current


def problems(actions: dict[str, Any], trigger: dict[str, Any] | None = None) -> list[str]:
    """check() on a flow made of `actions`."""
    flow = Flow(name="T", key="T", trigger=trigger or http_request_trigger(), actions=chain(actions))
    return check(flow.definition())


def run_after(actions: Mapping[str, Json], name: str) -> Json:
    """The runAfter of action `name`."""
    action = actions[name]
    assert isinstance(action, Mapping)
    return action["runAfter"]


def load_example(name: str) -> Flow:
    """The flow of flows/examples/<name>/flow.py."""
    return load_flow(FLOWS / "examples" / name / "flow.py")


def solution(*flows: Flow, publisher: str = "TestPublisher") -> Solution:
    """A solution of `flows` for the tests."""
    return Solution(
        unique_name="TestFlows",
        display_name="Test flows",
        publisher=publisher,
        prefix="test",
        option_prefix=10000,
        flows=list(flows),
    )


def home_settings(**changes: Json) -> dict[str, Json]:
    """flows/solution.json as a dict for the tests: a home solution "Home" (prefix test), with `changes` added."""
    settings: dict[str, Json] = {
        "uniqueName": "Home",
        "displayName": "Home flows",
        "publisher": "TestPublisher",
        "prefix": "test",
        "optionPrefix": 10000,
        "version": "1.0.0.0",
    }
    settings.update(changes)
    return settings


def extra_solution(unique_name: str = "Extra", flows: list[str] | None = None, **changes: str) -> dict[str, Json]:
    """One entry of "solutions" for the tests: `flows` defaults to stale-visits; `changes` set or override keys."""
    entry: dict[str, Json] = {
        "uniqueName": unique_name,
        "displayName": f"{unique_name} flows",
        "version": "2.0.0.0",
        "flows": ["stale-visits"] if flows is None else list(flows),
    }
    entry.update(changes)
    return entry


def flows_by_folder() -> dict[str, Flow]:
    """Two example flows by folder name, as build-all loads them: stale-visits and overdue-tasks."""
    return {"stale-visits": load_example("stale-visits"), "overdue-tasks": load_example("overdue-tasks")}


def read_zip(target: Path) -> dict[str, bytes]:
    """Every entry of a solution zip, by name."""
    with zipfile.ZipFile(target) as z:
        return {name: z.read(name) for name in z.namelist()}
