/**
 * @file The project this schema belongs to: the publisher (from flows/solution.json) and the solution
 * the tables go into. The id was made by pnpm schema:init: never change it, form and view ids come from it.
 */
import { defineProject } from "@schema-dsl";
import flowsSolution from "../flows/solution.json";

export const project = defineProject({
  key: "__KEY__",
  id: "__ID__",
  publisherFrom: flowsSolution,
  solution: { uniqueName: "__SOLUTION__", display: { en: "__SOLUTION__", fr: "__SOLUTION__" } },
});
