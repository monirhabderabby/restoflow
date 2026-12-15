import { describe, expect, it } from "vitest";
import { adminFormSchema, slugify, tenantFormSchema } from "./schemas";

describe("tenant form schemas", () => {
  it("slugifies names", () => {
    expect(slugify("Kacchi Bhai!")).toBe("kacchi-bhai");
    expect(slugify("  --A&B--  ")).toBe("a-b");
  });
  const base = {
    logoUrl: "https://x",
    name: "Kacchi",
    hqAddress: "Dhaka",
    subdomain: "kacchibhai",
  };
  it("accepts valid input with optional slogan", () => {
    expect(tenantFormSchema.safeParse(base).success).toBe(true);
    expect(tenantFormSchema.safeParse({ ...base, slogan: "" }).success).toBe(
      true,
    );
  });
  it("rejects missing logo and bad subdomains", () => {
    expect(tenantFormSchema.safeParse({ ...base, logoUrl: "" }).success).toBe(
      false,
    );
    for (const s of ["a", "Bad Name", "-x-", "a_b"])
      expect(
        tenantFormSchema.safeParse({ ...base, subdomain: s }).success,
      ).toBe(false);
  });
  it("requires a 10+ char admin password", () => {
    expect(
      adminFormSchema.safeParse({ email: "a@b.co", password: "short" }).success,
    ).toBe(false);
    expect(
      adminFormSchema.safeParse({ email: "a@b.co", password: "long-enough-1" })
        .success,
    ).toBe(true);
  });
});
