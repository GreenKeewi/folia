import { describe, expect, it } from "vitest";
import sitemap from "./sitemap";

describe("sitemap", () => {
  it("lists only the public landing page", () => {
    const result = sitemap();

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      url: "http://localhost",
      changeFrequency: "weekly",
      priority: 1,
    });
    expect(result[0].lastModified).toBeInstanceOf(Date);
  });
});
