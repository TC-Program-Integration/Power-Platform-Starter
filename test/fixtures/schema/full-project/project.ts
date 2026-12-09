/**
 * @file The project of the "full" test schema: every builder of @schema-dsl is used somewhere in
 * this folder, and its dist/schema.json is test/fixtures/schema/full.json.
 */
import { defineProject } from "@schema-dsl";
import flowsSolution from "./solution.json";

export const project = defineProject({
  key: "fulltest",
  id: "6f1c2a4e-9b3d-4c7a-8e21-5d0f3b9a7c11",
  publisherFrom: flowsSolution,
  solution: { uniqueName: "FullTest", display: { en: "Full test", fr: "Test complet" } },
});
