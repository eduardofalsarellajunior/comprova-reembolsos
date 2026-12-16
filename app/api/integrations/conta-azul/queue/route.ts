import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const secret = process.env.CONTA_AZUL_SYNC_CRON_SECRET;
  const supplied = request.headers.get("x-cron-secret") ??
    (request.headers.get("authorization") ?? "").replace(/^Bearer /, "");
  const actual = Buffer.from(supplied);
  const expected = Buffer.from(secret ?? "");
  if (!expected.length || actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  // Legacy export used supplier names and an obsolete payment schema. No ERP mutations in this pilot.
  return NextResponse.json({ error: "A exportação e a baixa financeira estão desativadas neste piloto." }, { status: 503 });
}
