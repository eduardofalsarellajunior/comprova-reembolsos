import { timingSafeEqual } from "node:crypto";
import { contaAzulAutoSendGate } from "@/lib/conta-azul-reimbursement";
import { consumeOneApprovedReimbursement } from "@/lib/conta-azul-reimbursement-worker";

export const runtime = "nodejs";
export const maxDuration = 60;
const headers = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  const secret = process.env.CONTA_AZUL_SYNC_CRON_SECRET;
  const authorization = request.headers.get("authorization") ?? "";
  if (!secret || secret.length < 32 || !authorization.startsWith("Bearer ") || authorization.length > 1024) {
    return Response.json({ error: "Não autorizado." }, { status: 401, headers });
  }
  const actual = Buffer.from(authorization.slice(7));
  const expected = Buffer.from(secret);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return Response.json({ error: "Não autorizado." }, { status: 401, headers });
  }
  const gate = contaAzulAutoSendGate(process.env, new URL(request.url).origin);
  if (!gate) return Response.json({ outcome: "disabled" }, { status: 503, headers });
  try {
    // The request cannot supply report IDs, amounts, supplier, account or dates.
    return Response.json({ outcome: await consumeOneApprovedReimbursement(gate) }, { headers });
  } catch {
    return Response.json({ outcome: "not_confirmed" }, { status: 503, headers });
  }
}
