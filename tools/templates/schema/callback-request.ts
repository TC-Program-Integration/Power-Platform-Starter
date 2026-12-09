/**
 * @file Callback request: the table of the first-feature tutorial, written as code. Replace it with
 * your own tables (one file each) and list them in index.ts.
 */
import { choice, date, existingTable, localChoice, lookup, memo, table, text } from "@schema-dsl";
import { project } from "./project";

/** Priority: stored as 0, 1, 2 (values: "raw"), the numbers the tutorial's code and flow use. */
export const Priority = localChoice(
  project,
  {
    Low: [0, { en: "Low", fr: "Basse" }],
    Normal: [1, { en: "Normal", fr: "Normale" }],
    Urgent: [2, { en: "Urgent", fr: "Urgente" }],
  },
  { values: "raw" },
);

export const CallbackRequest = table("__PREFIX___CallbackRequest", {
  display: { en: "Callback request", fr: "Demande de rappel" },
  plural: { en: "Callback requests", fr: "Demandes de rappel" },
  description: { en: "A request to be called back", fr: "Une demande d'être rappelé" },
  ownership: "user",
  primary: text("__PREFIX___Topic", {
    display: { en: "Topic", fr: "Sujet" },
    description: { en: "What the call is about", fr: "L'objet de l'appel" },
    required: "required",
  }),
  columns: {
    preferredDate: date("__PREFIX___PreferredDate", {
      display: { en: "Preferred date", fr: "Date souhaitée" },
      description: { en: "When to call back", fr: "Quand rappeler" },
    }),
    priority: choice("__PREFIX___Priority", {
      display: { en: "Priority", fr: "Priorité" },
      description: { en: "How soon to call back", fr: "Dans quel délai rappeler" },
      set: Priority,
      default: Priority.Normal.value,
    }),
    phone: text("__PREFIX___Phone", {
      display: { en: "Phone", fr: "Téléphone" },
      description: { en: "Number to call", fr: "Numéro à appeler" },
      format: "phone",
      maxLength: 50,
    }),
    notes: memo("__PREFIX___Notes", {
      display: { en: "Notes", fr: "Notes" },
      description: { en: "What the caller said", fr: "Ce que la personne a dit" },
      maxLength: 500,
    }),
    contact: lookup("__PREFIX___Contact", {
      display: { en: "Contact", fr: "Contact" },
      description: { en: "Who to call back", fr: "Qui rappeler" },
      target: () => existingTable("contact"),
    }),
  },
});
