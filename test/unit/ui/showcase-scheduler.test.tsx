import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SchedulerPanel } from "../../../src/features/quick-task/page/showcase/SchedulerPanel";

describe("scheduler showcase panel", () => {
  it("draws the sample calendar with its toolbar", () => {
    render(<SchedulerPanel />);
    expect(screen.getByRole("button", { name: /today/i })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /Montreal/ }).length).toBeGreaterThan(0);
  });
});
