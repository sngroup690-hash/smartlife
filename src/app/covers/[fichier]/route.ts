// Sert les couvertures ajoutées APRÈS le démarrage du site (nouvelle couverture envoyée,
// couverture redessinée avec de nouveaux prix). Next ne sert tout seul que les fichiers
// de public/ présents au démarrage : sans cette route, l'optimiseur d'images reçoit une
// erreur 404 et la carte du guide reste vide.
import { NextRequest } from "next/server";
import { readFile } from "fs/promises";
import path from "path";

export const runtime = "nodejs";

const DOSSIER = path.join(process.cwd(), "public", "covers");
const TYPES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", avif: "image/avif", gif: "image/gif" };

export async function GET(_req: NextRequest, { params }: { params: Promise<{ fichier: string }> }) {
  const { fichier } = await params;
  const nom = path.basename(decodeURIComponent(fichier));
  const ext = nom.split(".").pop()?.toLowerCase() || "";
  if (!TYPES[ext] || nom.startsWith(".")) return new Response("Introuvable", { status: 404 });
  try {
    const donnees = await readFile(path.join(DOSSIER, nom));
    return new Response(new Uint8Array(donnees), {
      headers: { "Content-Type": TYPES[ext], "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800" },
    });
  } catch {
    return new Response("Introuvable", { status: 404 });
  }
}
