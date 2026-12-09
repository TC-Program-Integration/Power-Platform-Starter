/**
 * Mock answers to the Web API requests the core makes with fetch() (core/webApi.ts getJson):
 * table definitions, choice options and N:N relationship definitions, from the mock data.
 *
 * In the mock data:
 *   "choices": { "task.prioritycode": [[0, "Low", "Basse"], [1, "Normal", "Normale"]], "isactive": "boolean" }
 *     keys are "table.column" (or just "column" for every table); French label is optional
 *   "relationships": { "schema_name": { "Entity1LogicalName": "a", "Entity2LogicalName": "b",
 *     "Entity1NavigationPropertyName": "a_bs", "Entity2NavigationPropertyName": "b_as" } }
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const defaultMockDataFile = path.join(path.dirname(fileURLToPath(import.meta.url)), "mock-data.json");

export const readMockData = (file = defaultMockDataFile) => JSON.parse(fs.readFileSync(file, "utf8"));

const notFound = (message) => ({ status: 404, body: { error: { message } } });

/** Builds a Dataverse Label object with UserLocalizedLabel and LocalizedLabels (1033/1036). */
function makeLabel(en, fr, languageId = 1033) {
  const french = typeof fr === "string" && fr !== "" ? fr : undefined;
  const localized = [{ Label: en, LanguageCode: 1033 }, ...(french ? [{ Label: french, LanguageCode: 1036 }] : [])];
  const active = languageId === 1036 && french ? french : en;
  return { UserLocalizedLabel: { Label: active, LanguageCode: languageId }, LocalizedLabels: localized };
}

/** Normalizes a choice option entry ([value, en, fr?] or [value, { en, fr }]). */
function choiceOption(entry, languageId) {
  const [value, first, second] = entry;
  if (first && typeof first === "object") return { Value: value, Label: makeLabel(first.en, first.fr, languageId) };
  return { Value: value, Label: makeLabel(first, second, languageId) };
}

/**
 * Answers one Web API metadata request.
 * @param {string} url  request path and query, decoded
 * @param {object} data  the mock data
 */
export function metadataResponse(url, data) {
  const languageId = Number(data.user?.languageId) || 1033;
  const attribute = url.match(/EntityDefinitions\(LogicalName='([^']+)'\)\/Attributes\(LogicalName='([^']+)'\)/);
  if (attribute) {
    const [, table, column] = attribute;
    const choice = data.choices?.[`${table}.${column}`] ?? data.choices?.[column];
    if (!choice) return notFound(`The mock data has no choices for ${table}.${column}.`);
    if (!url.includes("Microsoft.Dynamics")) {
      return { status: 200, body: { AttributeType: choice === "boolean" ? "Boolean" : "Picklist" } };
    }
    if (choice === "boolean") {
      return {
        status: 200,
        body: {
          OptionSet: {
            TrueOption: { Value: 1, Label: makeLabel("Yes", "Oui", languageId) },
            FalseOption: { Value: 0, Label: makeLabel("No", "Non", languageId) },
          },
        },
      };
    }
    return {
      status: 200,
      body: { OptionSet: { Options: choice.map((entry) => choiceOption(entry, languageId)) } },
    };
  }
  const entityMatch = url.match(/EntityDefinitions\(LogicalName='([^']+)'\)(?:\?|$)/);
  if (entityMatch) {
    const [, name] = entityMatch;
    const entry = data.tables?.[name];
    if (!entry) return notFound(`The mock data has no table "${name}".`);
    const display = entry.displayName;
    const displayName =
      typeof display === "string"
        ? makeLabel(display, undefined, languageId)
        : display && typeof display === "object"
          ? makeLabel(display.en, display.fr, languageId)
          : makeLabel(name, undefined, languageId);
    return {
      status: 200,
      body: {
        LogicalName: name,
        EntitySetName: entry.entitySet || `${name}s`,
        PrimaryIdAttribute: entry.idField || `${name}id`,
        PrimaryNameAttribute: entry.nameField,
        DisplayName: displayName,
      },
    };
  }
  const relationship = url.match(/RelationshipDefinitions\(SchemaName='([^']+)'\)/)?.[1];
  if (relationship) {
    const definition = data.relationships?.[relationship];
    return definition
      ? { status: 200, body: { SchemaName: relationship, ...definition } }
      : notFound(`No relationship ${relationship}.`);
  }
  return notFound(`The preview does not mock ${url}. Add it to tools/preview/mock-metadata.mjs.`);
}
