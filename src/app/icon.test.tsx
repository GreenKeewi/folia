import { describe, expect, it } from "vitest";
import Icon, { size, contentType } from "./icon";

describe("Icon", () => {
  it("exposes the expected size and content type", () => {
    expect(size).toEqual({ width: 32, height: 32 });
    expect(contentType).toBe("image/png");
  });

  it("renders an ImageResponse without throwing", () => {
    const response = Icon();
    expect(response).toBeTruthy();
    expect(response.headers.get("content-type")).toBe("image/png");
  });
});
