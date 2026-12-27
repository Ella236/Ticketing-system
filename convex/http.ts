import { httpRouter } from "convex/server";
import { ConvexError } from "convex/values";
import { auth } from "./auth";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import {
  INTAKE_EVENT,
  INTAKE_PATH,
  MAX_BODY,
  deriveSecret,
  masterSecretReady,
  normalizeCode,
  parseIntake,
  ticketLink,
  verifySignature,
} from "../shared/coreBanking";

const http = httpRouter();
auth.addHttpRoutes(http);
const json = (value: unknown, status = 200) => Response.json(value, { status });
const trusted = (request: Request, secret?: string) =>
  !!secret && request.headers.get("Authorization") === `Bearer ${secret}`;

async function ingest(
  request: Request,
  secret: string | undefined,
  callback: (data: any) => Promise<unknown>,
) {
  if (!trusted(request, secret)) return json({ error: "Unauthorized" }, 401);
  try {
    const body = await request.text();
    if (body.length > 20000) return json({ error: "Body too large" }, 413);
    return json(await callback(JSON.parse(body)));
  } catch (error) {
    return json(
      { error: error instanceof ConvexError ? error.data : "Invalid ingestion payload" },
      400,
    );
  }
}

http.route({
  path: "/ingest/metrics",
  method: "POST",
  handler: httpAction((ctx, request) =>
    ingest(request, process.env.METRICS_INGEST_SECRET, (data) =>
      ctx.runMutation(internal.monitoring.recordSample, data),
    ),
  ),
});
http.route({
  path: "/ingest/anomaly",
  method: "POST",
  handler: httpAction((ctx, request) =>
    ingest(request, process.env.BANKING_INGEST_SECRET, (data) =>
      ctx.runMutation(internal.operations.recordAnomaly, data),
    ),
  ),
});
http.route({
  path: "/ingest/deployment",
  method: "POST",
  handler: httpAction((ctx, request) =>
    ingest(request, process.env.DEPLOYMENT_INGEST_SECRET, (data) =>
      ctx.runMutation(internal.operations.recordDeployment, data),
    ),
  ),
});
http.route({
  pathPrefix: "/ping/",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    if (!trusted(request, process.env.HEALTHCHECK_INGEST_SECRET))
      return json({ error: "Unauthorized" }, 401);
    const token = new URL(request.url).pathname.slice("/ping/".length);
    const found = await ctx.runMutation(internal.monitoring.recordPing, { token });
    return new Response(null, { status: found ? 204 : 404 });
  }),
});

// Tickets from a credit union's core banking deployment. Every request is
// signed with that credit union's own secret; see docs/convex-setup.md.
http.route({
  path: INTAKE_PATH,
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const refuse = (reason: string) => {
      console.warn(`Core banking intake refused: ${reason}`);
      return json({ error: "Not signed as agreed." }, 401);
    };
    try {
      const body = await request.text();
      if (body.length > MAX_BODY) return json({ error: "Body too large" }, 413);
      const master = process.env.CORE_BANKING_MASTER_SECRET;
      if (!masterSecretReady(master)) return refuse("CORE_BANKING_MASTER_SECRET is not set");
      const given = request.headers.get("X-QSS-Credit-Union");
      const code = normalizeCode(given);
      const creditUnion = code ? await ctx.runQuery(internal.coreBanking.lookup, { code }) : null;
      // The signature is worked out even for an unknown code, so the answer takes as long.
      const failure = await verifySignature({
        secret: await deriveSecret(master, code ?? "UNKNOWN", creditUnion?.keyVersion ?? 1),
        timestamp: request.headers.get("X-QSS-Timestamp"),
        signature: request.headers.get("X-QSS-Signature"),
        body,
        nowMs: Date.now(),
      });
      if (!code || !creditUnion) return refuse(`unknown credit union ${JSON.stringify(given)}`);
      if (!creditUnion.active) return refuse(`${code} is not active`);
      if (failure) return refuse(`${code} sent a bad ${failure}`);
      const event = request.headers.get("X-QSS-Event");
      if (event !== null && event !== INTAKE_EVENT)
        return json({ error: `X-QSS-Event must be ${INTAKE_EVENT}.` }, 422);
      const idempotencyKey = request.headers.get("Idempotency-Key")?.trim() ?? "";
      if (!idempotencyKey || idempotencyKey.length > 200)
        return json({ error: "Idempotency-Key must be a string of 1 to 200 characters." }, 422);
      let data: unknown;
      try {
        data = JSON.parse(body);
      } catch {
        return json({ error: "The body must be JSON." }, 422);
      }
      const parsed = parseIntake(data);
      if (!parsed.ok) return json({ error: parsed.error }, 422);
      if (parsed.value.creditUnionCode && parsed.value.creditUnionCode !== code)
        return json({ error: "credit_union.code must be the code in X-QSS-Credit-Union." }, 422);
      const result = await ctx.runMutation(internal.coreBanking.intake, {
        code,
        idempotencyKey,
        ...parsed.value,
      });
      if (!result) return refuse(`${code} was switched off during the request`);
      const url = ticketLink(process.env.SITE_URL, result.reference);
      return json(
        { reference: result.reference, ...(url ? { url } : {}), status: result.status },
        result.created ? 201 : 200,
      );
    } catch (error) {
      console.error("Core banking intake failed", error);
      return json({ error: "The ticket could not be recorded. Try again." }, 500);
    }
  }),
});

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const fileError = (message: unknown, status: number) =>
  Response.json({ error: message }, { status, headers: cors });
http.route({
  path: "/files",
  method: "OPTIONS",
  handler: httpAction(async () => new Response(null, { status: 204, headers: cors })),
});
http.route({
  path: "/files",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    if (!(await ctx.auth.getUserIdentity())) return fileError("Unauthorized", 401);
    const params = new URL(request.url).searchParams;
    const ticketId = params.get("ticketId");
    const name = params.get("name");
    if (!ticketId || !name) return fileError("Missing file details", 400);
    const declaredSize = Number(request.headers.get("Content-Length"));
    if (declaredSize > 10 * 1024 * 1024) return fileError("Files must be 10 MB or smaller", 413);
    const file = await request.blob();
    if (file.size > 10 * 1024 * 1024) return fileError("Files must be 10 MB or smaller", 413);
    const storageId = await ctx.storage.store(file);
    try {
      await ctx.runMutation(internal.tickets.attach, { ticketId, storageId, name });
      return new Response(null, { status: 204, headers: cors });
    } catch (error) {
      await ctx.storage.delete(storageId);
      return fileError(
        error instanceof ConvexError ? error.data : "Could not attach the file",
        400,
      );
    }
  }),
});
http.route({
  path: "/files",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    if (!(await ctx.auth.getUserIdentity())) return fileError("Unauthorized", 401);
    const id = new URL(request.url).searchParams.get("id");
    if (!id) return fileError("Missing file ID", 400);
    try {
      const { storageId } = await ctx.runQuery(internal.tickets.fileAccess, { id });
      const blob = await ctx.storage.get(storageId);
      if (!blob) return fileError("Attachment unavailable", 404);
      return new Response(blob, {
        headers: {
          ...cors,
          "Content-Type": "application/octet-stream",
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    } catch {
      return fileError("Attachment unavailable", 404);
    }
  }),
});

export default http;
