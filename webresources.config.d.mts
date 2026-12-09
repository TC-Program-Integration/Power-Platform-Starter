/** Types for webresources.config.mjs, so the TypeScript configs can import it. */
interface Button {
  label: string;
  /** French label (LCID 1036) for bilingual command bars. */
  labelFr?: string;
  table: string;
  location?: "form" | "grid";
  function?: string;
  /** Font icon, such as "$clientsvg:Add". */
  icon?: string;
  /** Tooltip description (the title is the label). */
  tooltip?: string;
  /** French tooltip description (LCID 1036). */
  tooltipFr?: string;
  /** Place in the command bar; without it, the place set in the command designer is kept. */
  sequence?: number;
}
declare const config: { prefix: string; features: string[]; buttons?: Record<string, Button | Button[]> };
export default config;
