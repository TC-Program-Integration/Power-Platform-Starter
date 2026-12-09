"""Template: a web address other systems can call; it creates a record and answers.

Copy this folder to flows/<your-flow>/ and change it; `pnpm flows:build` then packages it.

Shows: an HTTP trigger with a schema, a Switch on a value of the request, a try/catch with scopes,
and a Response in both outcomes (a caller that gets no answer waits until it times out).
"""

from flowkit import Flow, compose, dataverse, http_request_trigger, response, switch, try_catch

REQUEST_SCHEMA = {
    "type": "object",
    "properties": {"kind": {"type": "string"}, "name": {"type": "string"}, "email": {"type": "string"}},
    "required": ["kind", "name"],
}

kind = "@triggerBody()?['kind']"

flow = Flow(
    name="Intake webhook",
    key="IntakeWebhook",
    description="Creates a contact or a task from a web request, and answers 200 or 500.",
    trigger=http_request_trigger(REQUEST_SCHEMA),
    actions=try_catch(
        "Intake",
        attempt={
            "Route_by_kind": switch(
                kind,
                cases={
                    "contact": {
                        "Create_contact": dataverse(
                            "CreateRecord",
                            {
                                "entityName": "contacts",
                                "item/lastname": "@triggerBody()?['name']",
                                "item/emailaddress1": "@triggerBody()?['email']",
                            },
                        )
                    },
                    "task": {
                        "Create_task": dataverse(
                            "CreateRecord", {"entityName": "tasks", "item/subject": "@triggerBody()?['name']"}
                        )
                    },
                },
                default={"Note_unknown_kind": compose("@{concat('Unknown kind: ', triggerBody()?['kind'])}")},
            ),
            "Respond_ok": response(200, {"status": "done"}),
        },
        handle={
            "Explain_failure": compose("@{result('Try_Intake')}"),
            "Respond_error": response(500, {"status": "failed"}),
        },
    ),
)
