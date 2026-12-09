/**
 * @file The "full" test schema.
 */
import { defineSchema, existingTable, manyToMany } from "@schema-dsl";
import { Finding } from "./finding";
import { project } from "./project";
import { Request } from "./request";
import { Simulator } from "./simulator";

export { Finding } from "./finding";
export { Request } from "./request";
export { Level, Simulator } from "./simulator";

export default defineSchema(project, {
  tables: [Request, Simulator, Finding],
  manyToMany: [
    manyToMany("ft_request_inspector", Request, existingTable("systemuser"), {
      menuA: { en: "Inspectors", fr: "Inspecteurs" },
      menuB: { en: "Requests", fr: "Demandes" },
    }),
    manyToMany("ft_simulator_twin", Simulator, Simulator),
  ],
});
