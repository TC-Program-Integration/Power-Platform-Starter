"""Where the flow reads and writes. Change a table or a day count here only."""

VISIT_SET = "pidev_sitevisits"  # entity SET name (the plural), not the logical name
STALE_AFTER_DAYS = 30  # a Planned visit older than this is closed
PROBLEMS = "Problems"  # name of the array variable that collects what went wrong
