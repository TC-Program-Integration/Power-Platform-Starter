/**
 * @file command.ts
 * @description Command bar entry point of the __Title__ feature. Bundled as the
 * web resource "<prefix>___resource___command.js" with the global "__Name__".
 *
 * Command setup (command designer): Library = that web resource, Function = "__Name__.open",
 * Parameter 1 = PrimaryControl.
 */

import { openRecordDialog } from "@core";
import { __Name__Config as Config } from "../config";

/** Opens the __Title__ dialog for the form's record. */
export function open(primaryControl: Xrm.FormContext): Promise<void> {
  return openRecordDialog(primaryControl, Config.pageWebResource, { title: Config.dialogTitle, width: 50, height: 60 });
}
