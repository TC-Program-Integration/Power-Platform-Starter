/**
 * The FetchXML queries behind the Dataverse checks, and helpers to read pac's table output.
 * Kept apart from schema.test.ts so the tests only hold assertions. Reuse them in your own scripts.
 */
// @ts-expect-error: plain JavaScript module shared with pnpm dv:q
import { pacFetch, runPac } from "../../tools/pac.mjs";

export interface PacResult {
  ok: boolean;
  output: string;
}

export const environment = process.env.DATAVERSE_URL ?? undefined;
export const fetchXml = (xml: string): Promise<PacResult> => pacFetch(xml, { environment });

export const escapeXml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export const columnsQuery = (table: string, columns: string[]) =>
  `<fetch count="1"><entity name="${table}">${columns.map((c) => `<attribute name="${c}" />`).join("")}</entity></fetch>`;

/** Lines of pac's table output that belong to one column (the attributename is on each row). */
export const rowsOf = (output: string, column: string) =>
  output.split(/\r?\n/).filter((line) => new RegExp(`(^|\\s)${column}(\\s|$)`).test(line));

/**
 * Choice options live in the stringmap table, which identifies tables by their number
 * (object type code). The number is looked up in the entity table; if that table cannot be
 * read, options are matched on the column name alone.
 */
export async function choiceOptionsOf(table: string, columns: string[]): Promise<PacResult & { note?: string }> {
  const entity = await fetchXml(
    `<fetch count="1"><entity name="entity"><attribute name="objecttypecode" /><attribute name="name" />
       <filter><condition attribute="name" operator="eq" value="${table}" /></filter></entity></fetch>`,
  );
  const row = entity.ok ? entity.output.split(/\r?\n/).find((line) => line.includes(table)) : undefined;
  const code = row?.match(/(?:^|\s)(\d{1,6})(?=\s|$)/)?.[1];
  const tableCondition = code ? `<condition attribute="objecttypecode" operator="eq" value="${code}" />` : "";

  const options = await fetchXml(
    `<fetch><entity name="stringmap">
       <attribute name="attributename" /><attribute name="attributevalue" /><attribute name="value" />
       <filter>
         ${tableCondition}
         <condition attribute="attributename" operator="in">${columns.map((c) => `<value>${c}</value>`).join("")}</condition>
       </filter>
     </entity></fetch>`,
  );
  return code ? options : { ...options, note: `Table number of ${table} not found; matched on column names only.` };
}

/** Up to five records whose name column contains the text. */
export const recordsNamedLike = (table: string, nameColumn: string, contains: string) =>
  fetchXml(
    `<fetch count="5"><entity name="${table}"><attribute name="${nameColumn}" />
       <filter><condition attribute="${nameColumn}" operator="like" value="%${escapeXml(contains)}%" /></filter>
     </entity></fetch>`,
  );

/** pac org who, against DATAVERSE_URL when set. */
export const whoAmI = (): Promise<PacResult> =>
  runPac(["org", "who", ...(environment ? ["--environment", environment] : [])]);

/**
 * One row of an N:N relationship's intersect table. Its logical name is normally the
 * relationship schema name in lower case.
 */
export const intersectRows = (schemaName: string) =>
  fetchXml(`<fetch count="1"><entity name="${schemaName.toLowerCase()}"><all-attributes /></entity></fetch>`);
