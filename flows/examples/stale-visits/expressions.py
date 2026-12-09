"""Action names and the expressions the steps share."""

from .settings import PROBLEMS, STALE_AFTER_DAYS

# Action names: each step is declared under one of these, and expressions refer to it by it.
LIST_STALE = "List_stale_visits"
FOR_EACH_VISIT = "For_each_stale_visit"

visit = f"items('{FOR_EACH_VISIT}')"  # the visit the loop is on
stale_rows = f"outputs('{LIST_STALE}')?['body/value']"
cutoff = f"formatDateTime(addDays(utcNow(), -{STALE_AFTER_DAYS}), 'yyyy-MM-dd')"
context = f"Visit @{{{visit}?['pidev_name']}}: "  # prefix for an error recorded by catch()
problems = f"variables('{PROBLEMS}')"
