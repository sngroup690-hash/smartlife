import { NextRequest, NextResponse } from "next/server";
import { isValidAdminPassword } from "@/lib/admin-auth";
import { rateLimit } from "@/lib/rate-limit";

// Vérifie un mot de passe admin (pages admin qui demandent le mot de passe).
export async function POST(req: NextRequest) {
  const limite = rateLimit(req, { limit: 10, windowMs: 15 * 60_000 });
  if (limite) return limite;
  const body = await req.json().catch(() => null);
  return NextResponse.json({ ok: isValidAdminPassword(body?.password) });
}
