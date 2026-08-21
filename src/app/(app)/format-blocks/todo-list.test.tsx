import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TodoList } from "./todo-list";

describe("TodoList", () => {
  it("renders each item's text and checkbox state", () => {
    render(
      <TodoList
        items={[
          { text: "Buy milk", done: false },
          { text: "Read chapter 3", done: true },
        ]}
      />,
    );

    expect(screen.getByLabelText("Buy milk")).not.toBeChecked();
    expect(screen.getByLabelText("Read chapter 3")).toBeChecked();
  });

  it("renders nothing for an empty list", () => {
    const { container } = render(<TodoList items={[]} />);
    expect(container.querySelector("ul")).toBeEmptyDOMElement();
  });

  it("applies strike-through styling only to done items", () => {
    render(<TodoList items={[{ text: "Task A", done: true }]} />);
    expect(screen.getByText("Task A")).toHaveClass("line-through");
  });

  it("does not apply strike-through styling to unfinished items", () => {
    render(<TodoList items={[{ text: "Task B", done: false }]} />);
    expect(screen.getByText("Task B")).not.toHaveClass("line-through");
  });

  it("toggles an item's done state when its checkbox is clicked", async () => {
    const user = userEvent.setup();
    render(<TodoList items={[{ text: "Toggle me", done: false }]} />);

    const checkbox = screen.getByLabelText("Toggle me");
    expect(checkbox).not.toBeChecked();

    await user.click(checkbox);
    expect(checkbox).toBeChecked();
    expect(screen.getByText("Toggle me")).toHaveClass("line-through");

    await user.click(checkbox);
    expect(checkbox).not.toBeChecked();
    expect(screen.getByText("Toggle me")).not.toHaveClass("line-through");
  });

  it("toggles items independently", async () => {
    const user = userEvent.setup();
    render(
      <TodoList
        items={[
          { text: "First", done: false },
          { text: "Second", done: false },
        ]}
      />,
    );

    await user.click(screen.getByLabelText("First"));

    expect(screen.getByLabelText("First")).toBeChecked();
    expect(screen.getByLabelText("Second")).not.toBeChecked();
  });
});
