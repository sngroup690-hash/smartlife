// Couverture faite avec un modèle : aperçu (sans rien enregistrer) ou enregistrement.
// GET  ?cle=…            → réglages d'une couverture déjà faite (pour la modifier)
// POST (formulaire)      → apercu=1 : image PNG réduite ; sinon : fabrique et renvoie { cover, cle }
import { NextRequest, NextResponse } from "next/server";
import { isValidAdminPassword } from "@/lib/admin-auth";
import { dessinerCouverture, dessinerFaceLivre } from "@/lib/modeles-couverture";
import { photosDuTitre, telechargerPhotoBanque } from "@/lib/couverture-auto";
import { MODELES_COUVERTURE } from "@/lib/modeles-couverture-liste";
import {
  lireConfig, enregistrerConfig, enregistrerImage, nouvelleCle, prixAffiches,
  fabriquerCouvertureModele, refaireFace, faceApercu, type ConfigModele,
} from "@/lib/couverture-modele-stockage";

export const runtime = "nodejs";
export const maxDuration = 180;

const autorise = (req: NextRequest) => isValidAdminPassword(req.headers.get("x-admin-password"));

export async function GET(req: NextRequest) {
  if (!autorise(req)) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  const cle = req.nextUrl.searchParams.get("cle") || "";
  const cfg = await lireConfig(cle);
  if (!cfg) return NextResponse.json({ error: "Introuvable" }, { status: 404 });
  return NextResponse.json({ cle, config: { ...cfg, image: undefined }, aUneImage: !!cfg.image });
}

const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export async function POST(req: NextRequest) {
  if (!autorise(req)) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  const f = await req.formData().catch(() => null);
  if (!f) return NextResponse.json({ error: "Données manquantes" }, { status: 400 });

  const texte = (k: string, max: number) => String(f.get(k) ?? "").slice(0, max);

  // Création automatique : photo à partir du titre + face du livre, puis 7 modèles proposés.
  if (f.get("auto") === "1") {
    const titre = texte("titre", 140).trim();
    if (!titre) return NextResponse.json({ error: "Écrivez d'abord le titre du guide." }, { status: 400 });
    const graine = Math.floor(Math.random() * 1_000_000);
    const { photo, candidats } = await photosDuTitre(titre, texte("description", 600), graine, Number(f.get("variante")) || 0);
    const face = await dessinerFaceLivre(titre, photo?.image ?? null, graine % 3, photo?.rogner ?? 0);
    const cle = nouvelleCle();
    const ids = MODELES_COUVERTURE.map((m) => m.id).sort(() => Math.random() - 0.5).slice(0, 7);
    const cfgAuto: ConfigModele = { modele: ids[0], titre, accroche: "", points: [], image3d: false, face: { titre, variante: graine % 3, rogner: photo?.rogner ?? 0 } };
    if (photo) cfgAuto.face!.photo = await enregistrerImage(cle, photo.image, "jpg");
    cfgAuto.image = await enregistrerImage(cle, face, "jpg");
    await enregistrerConfig(cle, cfgAuto);
    return NextResponse.json({ success: true, cle, propositions: ids, avecPhoto: !!photo, par: photo?.par || "", candidats });
  }

  const modele = texte("modele", 40);
  if (!MODELES_COUVERTURE.some((m) => m.id === modele)) return NextResponse.json({ error: "Modèle inconnu" }, { status: 400 });
  let points: string[] = [];
  try { points = (JSON.parse(texte("points", 2000)) as unknown[]).map((p) => String(p).slice(0, 80)).slice(0, 3); } catch { /* aucun */ }
  const cfg: ConfigModele = {
    modele,
    titre: texte("titre", 140),
    accroche: texte("accroche", 400),
    points,
    bandeau: texte("bandeau", 40) || undefined,
    image3d: f.get("image3d") === "1",
  };
  const prix = Number(f.get("prix")) || 0, officiel = Number(f.get("prixOfficiel")) || 0;

  // Image du livre : nouvelle image envoyée, sinon celle déjà gardée pour cette couverture.
  const ancienne = await lireConfig(texte("cle", 20));
  const fichier = f.get("image");
  let nouvelle: { donnees: Buffer; ext: string } | null = null;
  if (fichier && typeof fichier === "object" && "arrayBuffer" in fichier && fichier.size > 0) {
    const ext = TYPES[fichier.type];
    if (!ext) return NextResponse.json({ error: "Image en JPG, PNG ou WebP." }, { status: 400 });
    if (fichier.size > 12 * 1024 * 1024) return NextResponse.json({ error: "Image trop lourde (12 Mo au plus)." }, { status: 400 });
    nouvelle = { donnees: Buffer.from(await fichier.arrayBuffer()), ext };
  }
  const garder = f.get("sansImage") !== "1";
  // Photo choisie dans une banque (Pexels, Pixabay, Nappy) : téléchargée par le serveur.
  const photoUrl = texte("photoUrl", 600);
  if (photoUrl && !nouvelle) {
    const b = await telechargerPhotoBanque(photoUrl);
    if (!b) return NextResponse.json({ error: "Impossible de récupérer cette photo." }, { status: 400 });
    nouvelle = { donnees: b, ext: "jpg" };
  }

  // Remplacer seulement la photo de la face du livre (le titre et le dessin restent).
  if (f.get("remplacerPhoto") === "1") {
    if (!nouvelle) return NextResponse.json({ error: "Choisissez une photo." }, { status: 400 });
    const cleP = ancienne ? texte("cle", 20) : nouvelleCle();
    const base: ConfigModele = ancienne ?? { ...cfg };
    const maj = await refaireFace(cleP, { ...base, face: base.face ?? { titre: cfg.titre, variante: 0, rogner: 0 } }, cfg.titre || base.titre, nouvelle);
    await enregistrerConfig(cleP, maj);
    return NextResponse.json({ success: true, cle: cleP });
  }

  if (f.get("apercu") === "1") {
    const a = prixAffiches(prix, officiel);
    const image = nouvelle?.donnees ?? (garder ? await faceApercu(ancienne, cfg.titre) : null);
    const png = await dessinerCouverture({ ...cfg, prix: a.prix, prixOfficiel: a.officiel, image }, 540);
    return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png", "Cache-Control": "no-store" } });
  }

  const cle = ancienne ? texte("cle", 20) : nouvelleCle();
  let final: ConfigModele = cfg;
  if (nouvelle) final.image = await enregistrerImage(cle, nouvelle.donnees, nouvelle.ext);
  else if (garder && ancienne?.face) final = await refaireFace(cle, { ...cfg, face: ancienne.face }, cfg.titre);
  else if (garder && ancienne?.image) final.image = ancienne.image;
  await enregistrerConfig(cle, final);
  const cover = await fabriquerCouvertureModele(cle, final, prix, officiel);
  return NextResponse.json({ success: true, cle, cover });
}
