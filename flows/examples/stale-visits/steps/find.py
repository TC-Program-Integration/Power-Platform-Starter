"""Step 1: the Planned visits that are older than the cutoff."""

from flowkit import dataverse, init_variable

from ..expressions import cutoff
from ..settings import PROBLEMS, VISIT_SET

initialize_problems = init_variable(PROBLEMS, "array")  # variables are initialized at the top level only

list_stale_visits = dataverse(
    "ListRecords",
    {
        "entityName": VISIT_SET,
        "$select": "pidev_sitevisitid,pidev_name",
        "$filter": f"pidev_status eq 1 and pidev_visitdate lt @{{{cutoff}}}",  # 1 = Planned
    },
)
