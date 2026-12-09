import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ChoicePanel } from "../../../src/features/quick-task/page/showcase/ChoicePanel";
import { OverlayPanel } from "../../../src/features/quick-task/page/showcase/OverlayPanel";

describe("showcase panels for the overlay and choice components", () => {
  it("opens the modal and the menu, and shows which menu item was chosen", async () => {
    const user = userEvent.setup();
    render(<OverlayPanel />);
    await user.click(screen.getByRole("button", { name: "Open a modal..." }));
    expect(screen.getByRole("dialog", { name: "A modal" })).toBeTruthy();
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "More actions" }));
    await user.click(screen.getByRole("menuitem", { name: "Tag" }));
    expect(screen.getByText("Menu: Tag chosen.")).toBeTruthy();
    expect(screen.getByRole("button", { name: /settings/i })).toBeTruthy();
  });

  it("shows the segmented choice and changes it", async () => {
    const user = userEvent.setup();
    render(<ChoicePanel />);
    expect(screen.getByText("Chosen: list.")).toBeTruthy();
    await user.click(screen.getAllByRole("radio", { name: "Calendar" })[0]);
    expect(screen.getByText("Chosen: calendar.")).toBeTruthy();
  });
});
