"""Step 3: fail the run, listing every problem, when there was one."""

from flowkit import condition, terminate_with_list

from ..expressions import problems
from ..settings import PROBLEMS

if_any_problems = condition(
    {"and": [{"greater": [f"@length({problems})", 0]}]},
    then=terminate_with_list(PROBLEMS, "StaleVisitsFailed", "Report_problems"),
)
