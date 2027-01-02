export const runtime = "nodejs";

export async function POST() {
  return Response.json({ error: "O pagamento só pode ser confirmado pela consulta ao Conta Azul." },
    { status: 410, headers: { "Cache-Control": "no-store" } });
}
