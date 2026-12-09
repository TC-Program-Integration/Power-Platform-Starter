/**
 * @file Requests of the "full" test schema: every other column kind, a local and a raw choice,
 * status reasons, lookups to a schema table (defined later: circular), to an existing table and to a customer.
 */
import {
  bigNumber,
  choice,
  customer,
  date,
  decimal,
  existingChoice,
  existingTable,
  file,
  float,
  localChoice,
  lookup,
  memo,
  money,
  multiChoice,
  statusReasons,
  table,
  text,
  yesNo,
  type Table,
} from "@schema-dsl";
import { Finding } from "./finding";
import { project } from "./project";
import { Level, Simulator } from "./simulator";

const label = (en: string, fr: string) => ({
  display: { en, fr },
  description: { en: `${en} of the request`, fr: `${fr} de la demande` },
});

export const Kind = localChoice(project, {
  New: [0, { en: "New", fr: "Nouveau" }],
  Update: [1, { en: "Update", fr: "Mise à jour" }],
});
export const Priority = localChoice(
  project,
  { Low: [0, { en: "Low", fr: "Basse" }], High: [5, { en: "High", fr: "Haute" }] },
  { values: "raw" },
);
export const Status = statusReasons(project, {
  active: { Draft: [0, { en: "Draft", fr: "Brouillon" }], Review: [1, { en: "In review", fr: "En révision" }] },
  inactive: { Certified: [2, { en: "Certified", fr: "Certifié" }] },
  stateLabels: { active: { en: "Open", fr: "Ouverte" } },
});

export const Request = table("ft_Request", {
  display: { en: "Request", fr: "Demande" },
  plural: { en: "Requests", fr: "Demandes" },
  description: { en: "An evaluation request", fr: "Une demande d'évaluation" },
  ownership: "user",
  primary: text("ft_Number", { ...label("Number", "Numéro"), autonumber: "REQ-{SEQNUM:5}" }),
  columns: {
    email: text("ft_ContactEmail", {
      ...label("Contact email", "Courriel du contact"),
      format: "email",
      maxLength: 200,
    }),
    details: memo("ft_Details", label("Details", "Détails")),
    hours: decimal("ft_Hours", { ...label("Hours", "Heures"), precision: 1, min: 0, max: 1000 }),
    fee: money("ft_Fee", { ...label("Fee", "Frais"), precision: 2 }),
    ratio: float("ft_Ratio", label("Ratio", "Ratio")),
    big: bigNumber("ft_Counter", label("Counter", "Compteur")),
    urgent: yesNo("ft_Urgent", { ...label("Urgent", "Urgente"), default: true }),
    due: date("ft_DueDate", label("Due date", "Date d'échéance")),
    seen: date("ft_SeenOn", { ...label("Seen on", "Vue le"), behavior: "userLocal" }),
    kind: choice("ft_Kind", { ...label("Kind", "Genre"), set: Kind, default: Kind.New.value }),
    priority: choice("ft_Priority", { ...label("Priority", "Priorité"), set: Priority }),
    levels: multiChoice("ft_Levels", { ...label("Levels", "Niveaux"), set: Level }),
    region: choice("ft_Region", { ...label("Region", "Région"), set: existingChoice("ft_region") }),
    sla: file("ft_SlaDocument", { ...label("SLA document", "Document d'entente"), maxSizeKb: 4096 }),
    simulator: lookup("ft_SimulatorId", {
      ...label("Simulator", "Simulateur"),
      target: (): Table => Simulator,
      cascade: "restrict",
    }),
    finding: lookup("ft_FindingId", { ...label("Finding", "Constatation"), target: (): Table => Finding }),
    inspector: lookup("ft_InspectorId", {
      ...label("Inspector", "Inspecteur"),
      target: () => existingTable("systemuser"),
    }),
    client: customer("ft_ClientId", label("Client", "Client")),
  },
  keys: { number: { display: { en: "Number", fr: "Numéro" }, columns: ["primary", "simulator"] } },
  status: Status,
  activities: true,
  entitySetName: "ft_requestlist",
});
