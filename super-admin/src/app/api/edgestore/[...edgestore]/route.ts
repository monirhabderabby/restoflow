import { initEdgeStore } from "@edgestore/server";
import type { NextRequest } from "next/server";
import { createEdgeStoreNextHandler } from "@edgestore/server/adapters/next/app";

type Context = { role: string }; // '' = not authenticated (EdgeStore contexts can't hold null)

const API =
  process.env.API_URL ??
  process.env.NEXT_PUBLIC_API_URL ??
  "http://localhost:4000";

/** Only an authenticated SUPER_ADMIN (verified against the API with the caller's cookie) may upload. */
async function createContext({ req }: { req: NextRequest }): Promise<Context> {
  const cookie = req.headers.get("cookie");
  if (!cookie) return { role: "" };
  try {
    const res = await fetch(`${API}/api/v1/auth/me`, {
      headers: { cookie },
      cache: "no-store",
    });
    if (!res.ok) return { role: "" };
    const body = (await res.json()) as { data?: { user?: { role?: string } } };
    return { role: body.data?.user?.role ?? "" };
  } catch {
    return { role: "" };
  }
}

const es = initEdgeStore.context<Context>().create();

const edgeStoreRouter = es.router({
  tenantLogos: es
    .imageBucket({ maxSize: 2 * 1024 * 1024 })
    .beforeUpload(({ ctx }) => ctx.role === "SUPER_ADMIN")
    .beforeDelete(({ ctx }) => ctx.role === "SUPER_ADMIN"),
});

const handler = createEdgeStoreNextHandler({
  router: edgeStoreRouter,
  createContext,
});

export { handler as GET, handler as POST };
export type EdgeStoreRouter = typeof edgeStoreRouter;
