import { describe, expect, it } from "vitest";
import { detectTodos } from "./todos";

const textOf = (input: string) => detectTodos(input).map((todo) => todo.text);

describe("detectTodos", () => {
  it.each([
    ["I need to book the venue by Friday.", "Book the venue by Friday"],
    ["I need to call the bank", "Call the bank"],
    ["remind me to water the plants", "Water the plants"],
    ["todo: refactor the auth module", "Refactor the auth module"],
    ["TODO send the invoice", "Send the invoice"],
    ["action item: draft the press release", "Draft the press release"],
    ["I have to renew my passport.", "Renew my passport"],
    ["I should email Priya about the budget.", "Email Priya about the budget"],
    ["I must submit the grant application", "Submit the grant application"],
    ["We need to migrate the database.", "Migrate the database"],
    ["We should review the contract", "Review the contract"],
    ["Don't forget to pay the invoice", "Pay the invoice"],
    ["make sure to back up the drive", "Back up the drive"],
    ["Let's make sure we test on mobile", "We test on mobile"],
    ["follow up with the design team", "The design team"],
  ])("extracts a to-do from %j", (utterance, expected) => {
    expect(textOf(utterance)).toEqual([expected]);
  });

  it.each([
    "The weather today is really quite lovely.",
    "She said the deployment finished around noon.",
    "Do I need to bring anything?",
    "Should I call them back?",
    "He told me I need to relax more often.",
    "If I need to escalate, I'll ping you.",
    "",
    "   ",
  ])("finds no to-do in %j", (utterance) => {
    expect(detectTodos(utterance)).toEqual([]);
  });

  it("extracts several to-dos from one multi-sentence utterance", () => {
    expect(
      textOf(
        "I need to book the flight. We should confirm the hotel. The trip is in June.",
      ),
    ).toEqual(["Book the flight", "Confirm the hotel"]);
  });

  it("splits tasks chained with 'and then'", () => {
    expect(
      textOf("I need to buy milk and then I need to pick up the parcel"),
    ).toEqual(["Buy milk", "Pick up the parcel"]);
  });

  it("records which cue matched so the UI can explain the detection", () => {
    expect(detectTodos("remind me to stretch")).toEqual([
      { text: "Stretch", trigger: "remind-me" },
    ]);
  });

  it("strips trailing punctuation and capitalises the task", () => {
    expect(textOf("i need to sign the lease!!")).toEqual(["Sign the lease"]);
  });

  it("ignores a cue with no actual task after it", () => {
    expect(detectTodos("I need to.")).toEqual([]);
  });
});
