"""Step 2: close each stale visit. A failed write is recorded and the loop carries on."""

from flowkit import catch, chain, dataverse, foreach

from ..expressions import context, stale_rows, visit
from ..settings import PROBLEMS, VISIT_SET

close_visit = dataverse(
    "UpdateRecord",
    {
        "entityName": VISIT_SET,
        "recordId": f"@{visit}?['pidev_sitevisitid']",
        "item/pidev_status": 3,  # 3 = Closed
    },
)

# concurrency=1 because every iteration may append to the shared Problems variable.
for_each_visit = foreach(
    f"@{stale_rows}",
    chain({"Close_visit": close_visit, **catch("Close_visit", PROBLEMS, context)}),
    concurrency=1,
)
