/**
 * @file Findings of the "full" test schema: a parental lookup to requests (which also point back
 * here: circular), a lookup by logical name, and an organization-owned table without notes.
 */
import { lookup, table, text, type Table } from "@schema-dsl";
import { Request } from "./request";

export const Finding = table("ft_Finding", {
  display: { en: "Finding", fr: "Constatation" },
  plural: { en: "Findings", fr: "Constatations" },
  description: { en: "A finding of an evaluation", fr: "Une constatation d'une évaluation" },
  ownership: "user",
  primary: text("ft_Title", {
    display: { en: "Title", fr: "Titre" },
    description: { en: "Short title", fr: "Titre court" },
  }),
  columns: {
    request: lookup("ft_RequestId", {
      display: { en: "Request", fr: "Demande" },
      description: { en: "The request it belongs to", fr: "La demande à laquelle elle appartient" },
      target: (): Table => Request,
      cascade: "parental",
      menu: { en: "Findings", fr: "Constatations" },
      relationship: "ft_request_findings",
    }),
    simulator: lookup("ft_SimulatorId", {
      display: { en: "Simulator", fr: "Simulateur" },
      description: { en: "The simulator concerned", fr: "Le simulateur concerné" },
      target: "ft_simulator",
    }),
  },
  quickCreate: false,
});
