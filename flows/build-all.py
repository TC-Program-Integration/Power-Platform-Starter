"""Check the flows and build them (pnpm flows:build).

    python flows/build-all.py                         every flows/<name>/flow.py, one zip per solution
    python flows/build-all.py flows/examples/stale-visits   just these (folders or flow.py files)
    python flows/build-all.py --only-solution MyFlows     only that solution's zip and flow files
    python flows/build-all.py --publisher X --prefix y     override the home solution in flows/solution.json

Writes flows/out/<key>/flow.json (to review or diff), flows/out/flows.json (read by pnpm dv:verify) and
flows/out/<Solution>_<version>.zip for each solution (to import: make.powerapps.com > Solutions > Import).
Solutions and flows are listed in flows/solution.json. Nothing is sent anywhere.
With the default --out, it also adds the built flows to flows/flows.links.json (the links Flows as Code reads).
Every flow is checked first (flowkit.check); a problem stops the build.
"""

import argparse
import sys
from pathlib import Path

here = Path(__file__).resolve().parent
sys.path.insert(0, str(here))
from flowkit import Flow, FlowCheckError, load_flow, load_settings, solutions_for, write_project
from flowkit.build import override_home
from flowkit.build.links import LINKS_FILE, linked_flows, update_links


class Args(argparse.Namespace):
    """The command line, typed. The home-solution options are None unless given."""

    flows: list[str]
    publisher: str | None
    publisher_name: str | None
    publisher_name_fr: str | None
    prefix: str | None
    option_prefix: int | None
    solution: str | None
    solution_name: str | None
    solution_name_fr: str | None
    version: str | None
    only_solution: str | None
    out: str


def discovered() -> list[Path]:
    """Every flows/<name>/flow.py, sorted. lib, examples and out are not flows."""
    return sorted(p for p in here.glob("*/flow.py") if p.parent.name not in {"lib", "examples", "out"})


def load(file: Path) -> Flow:
    """Load one flow file; exits with the reason when it cannot be loaded."""
    try:
        return load_flow(file)
    except ValueError as error:
        sys.exit(str(error))


parser = argparse.ArgumentParser(description="Build flows into one solution zip per solution in flows/solution.json.")
parser.add_argument("flows", nargs="*", help="flow folders or flow.py files (default: flows/*/flow.py)")
parser.add_argument("--publisher", help="home solution: publisher unique name (no spaces)")
parser.add_argument("--publisher-name", help="home solution: publisher display name")
parser.add_argument("--publisher-name-fr", help="home solution: French publisher display name (1036)")
parser.add_argument("--prefix", help="home solution: prefix")
parser.add_argument("--option-prefix", type=int, help="home solution: option value prefix")
parser.add_argument("--solution", help="home solution: unique name")
parser.add_argument("--solution-name", help="home solution: display name")
parser.add_argument("--solution-name-fr", help="home solution: French display name (1036)")
parser.add_argument("--version", help="home solution: version, e.g. 1.0.0.0")
parser.add_argument("--only-solution", help="build only this solution: its zip and its flows (unique name)")
parser.add_argument("--out", default=str(here / "out"))
args = parser.parse_args(namespace=Args())

try:
    settings = override_home(
        load_settings(here / "solution.json"),
        publisher=args.publisher,
        publisher_display_name=args.publisher_name,
        publisher_display_name_fr=args.publisher_name_fr,
        prefix=args.prefix,
        option_prefix=args.option_prefix,
        unique_name=args.solution,
        display_name=args.solution_name,
        display_name_fr=args.solution_name_fr,
        version=args.version,
    )
except ValueError as error:
    sys.exit(str(error))

available = discovered()
files = [Path(p) / "flow.py" if Path(p).is_dir() else Path(p) for p in args.flows] if args.flows else available
if not files:
    sys.exit("No flows found. Create flows/<name>/flow.py (start from flows/examples/), or name one to build.")
flows = {f.parent.name: load(f) for f in files}

try:
    solutions, warnings = solutions_for(settings, flows, known={f.parent.name for f in available} | set(flows))
except ValueError as error:
    sys.exit(f"Not built:\n{error}")
for warning in warnings:
    print(f"Warning: {warning}")
names = [s.unique_name for s in solutions]
if args.only_solution and args.only_solution not in names:
    sys.exit(f'No solution "{args.only_solution}" in flows/solution.json. Solutions: {", ".join(names)}.')
for solution in solutions:
    if not solution.flows:
        print(f'Skipped "{solution.unique_name}": no flows to build.')
solutions = [s for s in solutions if s.flows]
if not solutions:
    sys.exit("Nothing to build: no solution has a flow.")

try:
    built = write_project(solutions, Path(args.out), only=args.only_solution)
except (ValueError, FlowCheckError) as error:
    sys.exit(f"Not built:\n{error}")
for solution, target in built:
    print(f"Built {target} (publisher {solution.publisher}, prefix {solution.prefix}, version {solution.version}):")
    for flow in solution.flows:
        print(
            f"  {flow.name}  connection references: {', '.join(flow.connection_reference(solution.flow_prefix, c) for c in flow.connectors())}"
        )

# The links file paths are relative to flows/out, so it is written only for the default output folder.
if Path(args.out).resolve() == (here / "out").resolve():
    links = update_links(here / LINKS_FILE, linked_flows([s for s, _ in built]))
    if links.warning:
        print(f"Warning: {links.warning}")
    elif links.changed:
        print(f"Updated {(here / LINKS_FILE).relative_to(here.parent).as_posix()} ({links.flows} flows)")
