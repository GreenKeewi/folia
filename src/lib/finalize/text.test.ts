import { describe, expect, it } from "vitest";
import { stemWord } from "./text";

describe("stemWord", () => {
  it("returns short words unchanged", () => {
    expect(stemWord("a")).toBe("a");
    expect(stemWord("to")).toBe("to");
    expect(stemWord("cat")).toBe("cat");
  });

  it("collapses -ies to -y", () => {
    expect(stemWord("emails")).toBe("email");
    expect(stemWord("stories")).toBe("story");
  });

  it("strips -ing", () => {
    expect(stemWord("emailing")).toBe("email");
    expect(stemWord("running")).toBe("runn");
  });

  it("strips -ed", () => {
    expect(stemWord("emailed")).toBe("email");
  });

  it("strips a trailing -s but not -ss", () => {
    expect(stemWord("email")).toBe("email");
    expect(stemWord("class")).toBe("class");
    expect(stemWord("cats")).toBe("cat");
  });

  it("leaves a word with no matching suffix untouched", () => {
    expect(stemWord("email")).toBe("email");
  });

  it("prioritizes -ies over the generic -s rule", () => {
    expect(stemWord("companies")).toBe("company");
  });

  it("collapses emailing/emails/email to the same stem", () => {
    expect(stemWord("emailing")).toBe(stemWord("email"));
    expect(stemWord("emails")).toBe(stemWord("email"));
  });
});
