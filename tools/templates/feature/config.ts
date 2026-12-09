/**
 * @file config.ts
 * @description Every Dataverse name the __Title__ feature uses. Change table and column
 * names here only; the code, the preview and the Dataverse checks all read them from here.
 */

export const __Name__Config = {
  /** The page's web resource name (the prefix comes from webresources.config.mjs). */
  pageWebResource: `${WEB_RESOURCE_PREFIX}___resource___page.html`,
  dialogTitle: { en: "__Title__", fr: "__TitleFr__" },

  /** The table the page creates a record in, and the columns it writes. */
  target: {
    table: "task",
    columns: {
      subject: "subject",
      description: "description",
      dueDate: "scheduledend",
      priority: "prioritycode",
    },
  },

  /**
   * The lookup that links the new record to the record the dialog was opened from.
   * For tasks this is "regarding", whose navigation property depends on the source table.
   */
  sourceBinding: (sourceTable: string) => `regardingobjectid_${sourceTable}_task@odata.bind`,
} as const;
