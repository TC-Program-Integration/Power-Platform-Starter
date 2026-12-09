/**
 * @file index.tsx
 * @description Entry point of the Quick task page, bundled as "<prefix>_quick_task_page.js":
 * mounts the React page into page.html's #root.
 */

import { mountPage } from "@ui";
import { QuickTaskPage } from "./QuickTaskPage";

mountPage(<QuickTaskPage />);
