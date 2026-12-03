import { NextRequest, NextResponse, after } from "next/server";
import { annoncerNouveauxGuides } from "@/lib/notifications-nouveautes";
import { readFile, writeFile, mkdir } from "fs/promises";
import path from "path";
import { isValidAdminPassword } from "@/lib/admin-auth";
import { mettreAJourCouvertures } from "@/lib/couverture-prix";

export const runtime = "nodejs";

const FILE = path.join(process.cwd(), "private", "ebooks-data.json");

export async function GET(req: NextRequest) {
  const pwd = req.headers.get("x-admin-password");
  if (!isValidAdminPassword(pwd)) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }
  try {
    const raw = await readFile(FILE, "utf-8");
    return NextResponse.json(JSON.parse(raw));
  } catch {
    return NextResponse.json({ ebooks: [], overrides: {}, actif: {} });
  }
}

export async function POST(req: NextRequest) {
  const pwd = req.headers.get("x-admin-password");
  if (!isValidAdminPassword(pwd)) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Données manquantes" }, { status: 400 });

  // Strip deletedAt from all ebooks and formations before persisting.
  // Soft-delete is local-only; only permanent deletion (absent from array) removes from server.
  if (Array.isArray(body.ebooks)) {
    body.ebooks = body.ebooks.map((e: Record<string, unknown>) => {
      const { deletedAt: _, ...rest } = e;
      return rest;
    });
  }
  if (Array.isArray(body.formations)) {
    body.formations = body.formations.map((f: Record<string, unknown>) => {
      const { deletedAt: _, ...rest } = f;
      return rest;
    });
  }

  // Couvertures : si le prix de vente ou le prix officiel a changé, on réécrit les prix sur l'image.
  const couvertures = Array.isArray(body.ebooks) ? await mettreAJourCouvertures(body) : {};

  await mkdir(path.dirname(FILE), { recursive: true });
  await writeFile(FILE, JSON.stringify(body, null, 2), "utf-8");
  // Nouveau guide visible : prévenir les clients abonnés à sa catégorie, après la réponse.
  after(() => annoncerNouveauxGuides().catch((e) => console.warn("[nouveautés] annonce des guides :", (e as Error).message)));
  return NextResponse.json({ success: true, couvertures });
}
