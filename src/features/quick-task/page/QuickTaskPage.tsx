/**
 * @file QuickTaskPage.tsx
 * @description The Quick task page: draws the form with the UI kit, validates it and saves the
 * record. Fields are declared in fields.ts, Dataverse names in config.ts, rules in rules.ts.
 */

import { useEffect, useState } from "react";
import { createThen, Metadata, openRecord, readSourceRecord, type SourceRecord } from "@core";
import {
  checkRequired,
  emptyValue,
  Field,
  type FieldValue,
  focusField,
  FormContext,
  type Language,
  LanguageSwitch,
  localize,
  type Localized,
  type Option,
  Page,
  parseChoice,
  parseDate,
  requiredError,
  Row,
  SaveBar,
  type SaveResult,
  TestDataBox,
  useLanguage,
  useSaveBar,
} from "@ui";
import { QuickTaskConfig as Config } from "../config";
import { type QuickTaskValues, validate } from "../logic/rules";
import { type FieldName, fieldSpecs } from "./fields";
import { Showcase } from "./showcase/Showcase";

const { table, columns } = Config.target;
const names = Object.keys(fieldSpecs) as FieldName[];
const savedMessage = {
  en: "Saved. Close this dialog, or open the new record.",
  fr: "Enregistré. Fermez cette fenêtre ou ouvrez le nouvel enregistrement.",
} as const;

/** Reads the form into the values the rules and the payload use. */
function toValues(values: Record<FieldName, FieldValue>): QuickTaskValues {
  return {
    subject: (values.subject as string).trim(),
    description: (values.description as string).trim(),
    dueDate: parseDate(values.dueDate as string),
    priority: parseChoice(values.priority as string),
  };
}

/** Maps the values to the target table's columns. */
async function toPayload(values: QuickTaskValues, source: SourceRecord): Promise<Record<string, unknown>> {
  const payload: Record<string, unknown> = {
    [columns.subject]: values.subject,
    [columns.description]: values.description || null,
    [columns.dueDate]: values.dueDate,
    [Config.sourceBinding(source.table)]: await Metadata.recordPath(source.table, source.id),
  };
  if (values.priority !== null) payload[columns.priority] = values.priority;
  return payload;
}

/** The Quick task page: loads the choice options, validates the form and saves the record. */
export function QuickTaskPage() {
  const { language } = useLanguage();
  const [values, setValues] = useState(
    () =>
      Object.fromEntries(names.map((name) => [name, emptyValue(fieldSpecs[name])])) as Record<FieldName, FieldValue>,
  );
  const [errors, setErrors] = useState<Partial<Record<FieldName, Localized>>>({});
  const [options, setOptions] = useState<Partial<Record<FieldName, Option[]>>>({});
  const [source, setSource] = useState<SourceRecord>();

  const bar = useSaveBar(async (): Promise<SaveResult | false> => {
    if (!source) return false;
    const required = checkRequired(fieldSpecs, values, () => true);
    if (required.first) {
      const missing = Object.fromEntries(
        (Object.keys(required.errors) as FieldName[]).map((name) => [name, requiredError(fieldSpecs[name])]),
      );
      setErrors(missing);
      focusField(fieldSpecs[required.first]);
      return false;
    }
    const typed = toValues(values);
    const now = new Date();
    const problem = validate(typed, now, language);
    if (problem) {
      setErrors({ [problem.field]: (lang: Language) => validate(typed, now, lang)?.message ?? problem.message });
      focusField(fieldSpecs[problem.field]);
      return false;
    }
    // Add follow-up writes (links, child records) in the callback; a failure there deletes the record again.
    const id = await createThen(table, await toPayload(typed, source), () => Promise.resolve());
    return { message: savedMessage, open: () => openRecord(table, id) };
  });

  // Read the source record and load the choice options in the active language.
  const { ready, loadFailed } = bar;
  useEffect(() => {
    document.title = localize(Config.dialogTitle, language);
    let current = true;
    const stale = () => !current;
    void (async () => {
      try {
        const record = readSourceRecord();
        const priority = await fieldSpecs.priority.load(language);
        if (stale()) return;
        setSource(record);
        setOptions({ priority });
        ready();
      } catch (error) {
        if (!stale()) loadFailed(error);
      }
    })();
    return () => {
      current = false;
    };
  }, [language, ready, loadFailed]);

  const change = (name: string, value: FieldValue) => {
    setValues((previous) => ({ ...previous, [name]: value }));
    setErrors((previous) => ({ ...previous, [name]: undefined }));
  };

  /** Fills the form with sample values (non-production only). */
  const fillTestData = () => {
    const tag = Math.random().toString(36).slice(2, 7).toUpperCase();
    const priority = options.priority?.[0]?.value ?? "";
    const description =
      language === "fr" ? "Créé à partir de l’outil de données d’essai." : "Created from the test-data helper.";
    setValues((previous) => ({ ...previous, subject: `TEST ${tag}`, description, priority }));
  };

  return (
    <FormContext.Provider
      value={{ specs: fieldSpecs, values, errors, options, locked: {}, isVisible: () => true, change }}
    >
      <Page title={Config.dialogTitle} titleActions={<LanguageSwitch />}>
        <TestDataBox onFill={fillTestData} />
        <Field name="subject" />
        <Row>
          <Field name="priority" />
          <Field name="dueDate" />
        </Row>
        <Field name="description" />
        <SaveBar bar={bar} />
        <Showcase />
      </Page>
    </FormContext.Provider>
  );
}
