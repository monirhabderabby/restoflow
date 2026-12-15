import { afterEach, describe, expect, it, vi } from "vitest";
import { api, ApiError } from "./api-client";

afterEach(() => vi.unstubAllGlobals());

describe("api client", () => {
  it("unwraps data", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ data: { ok: 1 } }), { status: 200 }),
        ),
    );
    await expect(api("/x")).resolves.toEqual({ ok: 1 });
  });
  it("maps the error envelope", async () => {
    const body = { error: { code: "BOOKING_CONFLICT", message: "taken" } };
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(new Response(JSON.stringify(body), { status: 409 })),
    );
    await expect(api("/x")).rejects.toMatchObject({
      status: 409,
      code: "BOOKING_CONFLICT",
    });
    await expect(api("/x")).rejects.toBeInstanceOf(ApiError);
  });
});
