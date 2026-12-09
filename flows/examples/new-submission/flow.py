"""Template: when an item is added to a SharePoint list, tell the team and look up the submitter's manager.

Copy this folder to flows/<your-flow>/ and change it; `pnpm flows:build` then packages it.

Shows: a SharePoint trigger with a trigger condition, parallel branches (a Teams post and a manager lookup),
condition builders, and run options (retries) on a call that can fail for a moment.
"""

from flowkit import (
    Flow,
    chain,
    condition,
    get_manager,
    greater,
    ok,
    parallel,
    post_teams_message,
    send_email,
    sharepoint_trigger,
    trigger_options,
    with_options,
)

flow = Flow(
    name="New submission",
    key="NewSubmission",
    description="Posts new SharePoint items in Teams and emails the submitter's manager.",
    trigger=trigger_options(
        sharepoint_trigger("https://contoso.sharepoint.com/sites/team", "00000000-0000-0000-0000-000000000000"),
        conditions=["@not(empty(triggerOutputs()?['body/Author/Email']))"],
        concurrency=1,
    ),
    actions=chain(
        {
            **parallel(
                {},
                {
                    "Post_in_Teams": post_teams_message(
                        "00000000-0000-0000-0000-000000000000",
                        "19:channel@thread.tacv2",
                        "New item: @{triggerOutputs()?['body/Title']}",
                    ),
                    "Get_manager": get_manager("@triggerOutputs()?['body/Author/Email']"),
                },
            ),
            "If_manager_found": condition(
                greater("@length(string(outputs('Get_manager')?['body/mail']))", 0),
                then=chain(
                    {
                        "Email_manager": with_options(
                            send_email(
                                "@outputs('Get_manager')?['body/mail']",
                                "New submission: @{triggerOutputs()?['body/Title']}",
                                "<p>A new item was added.</p>",
                            ),
                            retries=2,
                        )
                    }
                ),
                after=ok("Post_in_Teams", "Get_manager"),
            ),
        }
    ),
)
