"""Step 1: the Planned visits that are older than the cutoff. The list is paged, so every visit is found."""

from flowkit import dataverse, init_variable

from ..expressions import cutoff
from ..settings import PROBLEMS, VISIT_SET

initialize_problems = init_variable(PROBLEMS, "array")  # variables are initialized at the top level only

list_stale_visits = dataverse(
    "ListRecords",
    {
        "entityName": VISIT_SET,
        "$select": "pidev_sitevisitid,pidev_name",
        # 1 = Planned. This example has no choice lookup in the code, so its option numbers are written here.
        "$filter": f"pidev_status eq 1 and pidev_visitdate lt @{{{cutoff}}}",
    },
)
list_stale_visits["runtimeConfiguration"] = {
    "paginationPolicy": {"minimumItemCount": 5000}
}  # every page, not the first
