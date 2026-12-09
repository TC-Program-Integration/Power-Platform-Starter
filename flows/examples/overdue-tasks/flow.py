"""Template: every weekday at 7:00, emails the owner of each open task that is past due.

Copy this folder to flows/<your-flow>/ and change it; `pnpm flows:build` then packages it.

Shows: a scheduled trigger, a Dataverse query with $expand, a loop, an Outlook email,
catch() + terminate_with_list() so a failed email is reported without stopping the others.
"""

from flowkit import (
    Flow,
    catch,
    chain,
    condition,
    connector,
    dataverse,
    foreach,
    init_variable,
    recurrence,
    terminate_with_list,
)

PROBLEMS = "Problems"
task = "items('For_each_overdue_task')"

flow = Flow(
    name="Overdue task reminder",
    name_fr="Rappel des tâches en retard",
    key="OverdueTasks",
    description="Emails the owner of every open task that is past due.",
    trigger=recurrence(
        "Week", 1, hours=[7], minutes=[0], week_days=["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]
    ),
    actions=chain(
        {
            "Initialize_Problems": init_variable(PROBLEMS, "array"),
            "List_overdue_tasks": dataverse(
                "ListRecords",
                {
                    "entityName": "tasks",
                    "$select": "activityid,subject,scheduledend",
                    "$filter": "statecode eq 0 and scheduledend lt @{utcNow()}",
                    "$expand": "owninguser($select=internalemailaddress,fullname)",
                },
            ),
            "For_each_overdue_task": foreach(
                "@outputs('List_overdue_tasks')?['body/value']",
                chain(
                    {
                        "Send_reminder": connector(
                            "shared_office365",
                            "SendEmailV2",
                            {
                                "emailMessage/To": f"@{task}?['owninguser']?['internalemailaddress']",
                                "emailMessage/Subject": f"Overdue: @{{{task}?['subject']}}",
                                "emailMessage/Body": f"<p>Hello @{{{task}?['owninguser']?['fullname']}},</p>"
                                f"<p>The task <b>@{{{task}?['subject']}}</b> was due on "
                                f"@{{formatDateTime({task}?['scheduledend'], 'yyyy-MM-dd')}}.</p>",
                                "emailMessage/Importance": "Normal",
                            },
                        ),
                        **catch("Send_reminder", PROBLEMS, f"Task @{{{task}?['activityid']}}: "),
                    }
                ),
                concurrency=1,
            ),
            "If_any_problems": condition(
                {"and": [{"greater": [f"@length(variables('{PROBLEMS}'))", 0]}]},
                then=terminate_with_list(PROBLEMS, "RemindersFailed"),
            ),
        }
    ),
)
