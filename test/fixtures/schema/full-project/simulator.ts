/**
 * @file Simulators of the "full" test schema: a self lookup, a global choice, an image and a key.
 */
import { globalChoice, image, lookup, table, text, wholeNumber, type Table } from "@schema-dsl";
import { project } from "./project";

export const Level = globalChoice(
  project,
  "ft_Level",
  { display: { en: "Level", fr: "Niveau" }, description: { en: "Qualification level", fr: "Niveau de qualification" } },
  {
    A: [0, { en: "Level A", fr: "Niveau A" }],
    B: [1, { en: "Level B", fr: "Niveau B" }],
    D: [3, { en: "Level D", fr: "Niveau D" }, { en: "Full flight", fr: "Vol complet" }],
  },
);

export const Simulator = table("ft_Simulator", {
  display: { en: "Simulator", fr: "Simulateur" },
  plural: { en: "Simulators", fr: "Simulateurs" },
  description: { en: "A flight simulator", fr: "Un simulateur de vol" },
  ownership: "organization",
  primary: text("ft_RegId", {
    display: { en: "Registration ID", fr: "ID d'immatriculation" },
    description: { en: "Registration number", fr: "Numéro d'immatriculation" },
    required: "required",
    maxLength: 20,
  }),
  columns: {
    seats: wholeNumber("ft_Seats", {
      display: { en: "Seats", fr: "Sièges" },
      description: { en: "Seats in the cockpit", fr: "Sièges dans le poste de pilotage" },
      min: 1,
      max: 8,
    }),
    picture: image("ft_Picture", {
      display: { en: "Picture", fr: "Photo" },
      description: { en: "Photo of the simulator", fr: "Photo du simulateur" },
      primary: true,
    }),
    replaces: lookup("ft_ReplacesId", {
      display: { en: "Replaces", fr: "Remplace" },
      description: { en: "The simulator this one replaces", fr: "Le simulateur que celui-ci remplace" },
      target: (): Table => Simulator,
    }),
  },
  keys: { regId: { display: { en: "Registration ID", fr: "ID d'immatriculation" }, columns: ["primary"] } },
  notes: true,
});
