/**
 * @file The project's schema: every table, with the names code imports (import { CallbackRequest } from "@schema").
 * pnpm build checks it and writes dist/schema.json; push it with Schema as Code in XrmToolBox.
 */
import { defineSchema } from "@schema-dsl";
import { CallbackRequest } from "./callback-request";
import { project } from "./project";

export { CallbackRequest, Priority } from "./callback-request";
export { project } from "./project";

export default defineSchema(project, {
  tables: [CallbackRequest],
});
