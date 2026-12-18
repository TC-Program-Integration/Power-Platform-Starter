"""Closes every Planned site visit older than 30 days, once a day."""

from flowkit import Flow, chain, recurrence

from .expressions import FOR_EACH_VISIT, LIST_STALE
from .settings import TIME_ZONE
from .steps.close import for_each_visit
from .steps.find import initialize_problems, list_stale_visits
from .steps.report import if_any_problems

flow = Flow(
    name="Close stale site visits",
    key="StaleVisits",
    description="Closes Planned site visits older than 30 days.",
    trigger=recurrence("Day", 1, time_zone=TIME_ZONE, hours=[6]),
    actions=chain(
        {
            "Initialize_Problems": initialize_problems,
            LIST_STALE: list_stale_visits,
            FOR_EACH_VISIT: for_each_visit,
            "If_any_problems": if_any_problems,
        }
    ),
)
