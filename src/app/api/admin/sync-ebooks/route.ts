import { NextRequest, NextResponse, after } from "next/server";
import { annoncerNouveauxGuides } from "@/lib/notifications-nouveautes";
import { readFile, writeFile, mkdir } from "fs/promises";
import path from "path";
import { isValidAdminPassword } from "@/lib/admin-auth";
import { lireGabarit, genererCouverture, adresseCouverture, couvertureDuGabarit } from "@/lib/couverture-prix";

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

type Livre = { id: string; price?: number; originalPrice?: number; cover?: string };

/** Pour chaque guide qui a un gabarit : la couverture suit toujours le prix de vente et le prix officiel enregistrés. */
async function mettreAJourCouvertures(body: { ebooks: Livre[]; overrides?: Record<string, Partial<Livre>> }) {
  const changees: Record<string, string> = {};
  for (const e of body.ebooks) {
    try {
      const o = body.overrides?.[e.id];
      const cle = o?.cover ? o : e; // là où la couverture est rangée
      const prix = Number(o?.price ?? e.price), officiel = Number(o?.originalPrice ?? e.originalPrice);
      if (!(prix > 0) || !(officiel > prix)) continue;
      const g = await lireGabarit(e.id);
      if (!g || !couvertureDuGabarit(g, cle.cover)) continue; // couverture remplacée à la main : on n'y touche pas
      const voulue = adresseCouverture(g, prix, officiel);
      if (cle.cover === voulue) continue;
      cle.cover = await genererCouverture(g, prix, officiel);
      changees[e.id] = cle.cover;
    } catch (err) {
      console.warn("[couverture-prix]", e.id, (err as Error).message);
    }
  }
  return changees;
}
