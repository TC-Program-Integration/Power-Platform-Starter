/**
 * @file fakeChartJs.ts
 * @description A stand-in for the chart.js module, for tests that render a page with a `Chart`
 * (jsdom has no canvas). Use: `vi.mock("chart.js", async () => (await import("../helpers/fakeChartJs")).fakeChartJs)`.
 */

import { vi } from "vitest";

/** Does nothing, like every chart.js part the kit registers. */
class FakeChart {
  static register = vi.fn();
  data: unknown;
  update = vi.fn();
  destroy = vi.fn();

  /** Keeps the data the chart was made with. */
  constructor(
    public canvas: HTMLCanvasElement,
    config: { data: unknown },
  ) {
    this.data = config.data;
  }
}

const part = {};

/** The module's exports that `@ui/chart` imports. */
export const fakeChartJs = {
  Chart: FakeChart,
  ArcElement: part,
  BarController: part,
  BarElement: part,
  CategoryScale: part,
  DoughnutController: part,
  Legend: part,
  LinearScale: part,
  LineController: part,
  LineElement: part,
  PieController: part,
  PointElement: part,
  Tooltip: part,
};
