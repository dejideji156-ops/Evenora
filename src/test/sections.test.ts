import { describe, expect, it } from "vitest";
import { isKind, kindForSection, parseSection, sections } from "@/lib/sections";

describe("sections", () => {
  it("Today shows every record type", () => {
    expect(kindForSection("Today")).toBeNull();
  });
  it("each other section filters by a record type the database accepts", () => {
    expect(kindForSection("Bills")).toBe("bill");
    expect(kindForSection("Warranties")).toBe("warranty");
    for (const s of sections) {
      const kind = kindForSection(s);
      if (kind !== null) expect(isKind(kind)).toBe(true);
    }
  });
  it("falls back to Today for an unknown section", () => {
    expect(parseSection("nope")).toBe("Today");
    expect(parseSection("Travel")).toBe("Travel");
  });
});
