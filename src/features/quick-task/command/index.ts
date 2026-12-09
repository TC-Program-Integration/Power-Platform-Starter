/**
 * @file command.ts
 * @description Command bar entry point of the Quick task feature. Bundled as the
 * web resource "<prefix>_quick_task_command.js" with the global "QuickTask".
 *
 * Command setup (command designer): Library = that web resource, Function = "QuickTask.open",
 * Parameter 1 = PrimaryControl.
 */

import { openRecordDialog } from "@core";
import { QuickTaskConfig as Config } from "../config";

/** Opens the Quick task dialog for the form's record. */
export function open(primaryControl: Xrm.FormContext): Promise<void> {
  return openRecordDialog(primaryControl, Config.pageWebResource, { title: Config.dialogTitle, width: 50, height: 60 });
}
