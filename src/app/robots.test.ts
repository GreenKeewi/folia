import { describe, expect, it } from "vitest";
import robots from "./robots";

describe("robots", () => {
  it("allows the landing page but disallows app and api surfaces", () => {
    const result = robots();

    expect(result.rules).toEqual({
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/auth/", "/format-blocks"],
    });
  });

  it("points to the sitemap at the site's base url", () => {
    const result = robots();

    expect(result.sitemap).toBe("http://localhost/sitemap.xml");
  });
});
