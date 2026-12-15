import { render, screen } from "@testing-library/react";
import { vi } from "vitest";
import { entry, sampleResources } from "@ui/scheduler/sample";
import { TeamGrid, type TeamGridProps } from "@ui/scheduler/team/TeamGrid";

/** Three entries on the first two weeks of November 2026: a visit of Ben, a holiday of everyone, one of nobody. */
export const teamEvents = [
  entry({
    id: "v",
    title: "Visit",
    start: "2026-11-10",
    end: "2026-11-11",
    resourceIds: ["ben"],
    editable: true,
    travelBefore: 1,
  }),
  entry({ id: "h", title: "Holiday", start: "2026-11-11", end: "2026-11-11", team: true }),
  entry({ id: "u", title: "Nobody's", start: "2026-11-04", end: "2026-11-04" }),
];

/** The grid on the first two weeks of November 2026 with spies for every callback. */
export function setupTeam(overrides: Partial<TeamGridProps> = {}) {
  const props = {
    events: teamEvents,
    resources: sampleResources,
    from: "2026-11-01",
    days: 14,
    today: "2026-11-04",
    onNavigate: vi.fn(),
    onWeeks: vi.fn(),
    onSelect: vi.fn(),
    onMove: vi.fn(),
    onResize: vi.fn(),
    onCreateRange: vi.fn(),
    onDropFromOutside: vi.fn(),
    ...overrides,
  } satisfies TeamGridProps;
  render(<TeamGrid {...props} />);
  return props;
}

/** The cells of a row, one for each day, first day first. */
export const teamCells = (row: string) => [...screen.getByRole("group", { name: row }).querySelectorAll(".pp-tg-cell")];

/** A drag event's data: the page only reads that it exists. */
export const dataTransfer = { setData: () => undefined, effectAllowed: "" };

/** Fresh drag payload per interaction so effectAllowed and dropEffect never leak across drags. */
export const createDataTransfer = () => ({ setData: () => undefined, effectAllowed: "", dropEffect: "" });
