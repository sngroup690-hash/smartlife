// Redessine le prix de vente et le prix officiel (barré) sur la couverture d'un guide.
// Chaque guide déjà analysé a un « gabarit » dans private/gabarits-couvertures/ :
//   <id>.png  = la couverture sans les prix (prix effacés proprement)
//   <id>.json = où et comment écrire chaque prix (boîte, couleur, style, barre)
// Quand l'admin change un prix, on repart du gabarit et on écrit les nouveaux prix.
import { createCanvas, loadImage, GlobalFonts, type SKRSContext2D } from "@napi-rs/canvas";
import { readFile, writeFile, access } from "fs/promises";
import path from "path";
import { cleDeCouverture, lireConfig, adresseModele, fabriquerCouvertureModele } from "@/lib/couverture-modele-stockage";

const DOSSIER_GABARITS = path.join(process.cwd(), "private", "gabarits-couvertures");
const DOSSIER_COUVERTURES = path.join(process.cwd(), "public", "covers");
const POLICE = "Montserrat Couverture";
let policeChargee = false;

type Zone = {
  role: "promo" | "barre";
  style: "normal" | "petit_cfa";
  boite: [number, number, number, number];
  couleur: [number, number, number];
  modele: string;
  long_ref?: number | null;
  barree: "ligne" | "croix" | boolean | null;
};
export type Gabarit = { id: string; cover: string; zones: Zone[] };

function chargerPolice() {
  if (policeChargee) return;
  GlobalFonts.registerFromPath(path.join(process.cwd(), "assets", "polices", "Montserrat-ExtraBold.ttf"), POLICE);
  policeChargee = true;
}

export async function lireGabarit(id: string): Promise<Gabarit | null> {
  if (!/^[\w.-]+$/.test(id)) return null;
  try {
    return JSON.parse(await readFile(path.join(DOSSIER_GABARITS, id + ".json"), "utf-8")) as Gabarit;
  } catch {
    return null;
  }
}

/** Écrit le montant comme l'ancien texte : même séparateur, même « F » / « FCFA ». */
function modeleTexte(t: string, montant: number): string {
  const s = t.replace(/O/g, "0");
  const m = s.match(/\d{1,3}(?:([ ., ])\d{3})+|\d{4,6}/);
  const sep = m && m[1] ? m[1] : s.includes(".") ? "." : "";
  const nb = sep ? String(montant).replace(/\B(?=(\d{3})+(?!\d))/g, sep) : String(montant);
  if (!m || m.index == null) return nb + "FCFA";
  return (s.slice(0, m.index) + nb + s.slice(m.index + m[0].length)).replace(/f\s*c\s*f\s*a/gi, "FCFA");
}

/** Boîte d'encre du texte (comme PIL textbbox) : gauche, haut, largeur, hauteur, par rapport au point d'écriture. */
function encre(ctx: SKRSContext2D, texte: string, taille: number) {
  ctx.font = `${taille}px "${POLICE}"`;
  const m = ctx.measureText(texte);
  const g = -m.actualBoundingBoxLeft, h = -m.actualBoundingBoxAscent;
  return { g, h, l: m.actualBoundingBoxRight - g, t: m.actualBoundingBoxDescent - h };
}

function trait(ctx: SKRSContext2D, x0: number, y0: number, x1: number, y1: number, couleur: string, epaisseur: number) {
  ctx.strokeStyle = couleur;
  ctx.lineWidth = epaisseur;
  ctx.lineCap = "butt";
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

function ecrireZone(ctx: SKRSContext2D, z: Zone, montant: number) {
  const [x0, y0, x1, y1] = z.boite;
  const coul = `rgb(${z.couleur.join(",")})`;
  ctx.fillStyle = coul;
  ctx.textBaseline = "alphabetic";
  const nouveau = modeleTexte(z.modele, montant);
  const h0 = y1 - y0;

  if (z.style === "petit_cfa") {
    let taille = 8;
    while (taille <= 300) {
      const e = encre(ctx, nouveau, taille + 1);
      if (e.l > (x1 - x0) * 1.02 || e.t > h0 * 0.95) break;
      taille++;
    }
    const e = encre(ctx, nouveau, taille);
    const tx = x0 - e.g, ty = (y0 + y1) / 2 - e.t / 2 - e.h;
    ctx.fillText(nouveau, tx, ty);
    const ep = encre(ctx, "CFA", Math.max(8, Math.floor(taille * 0.42)));
    const bas = ty + e.h + e.t;
    ctx.fillText("CFA", x0 + e.l + 3 - ep.g, bas - (ep.h + ep.t));
    if (z.barree) {
      const yb = Math.floor((y0 + y1) / 2 + e.t * 0.05);
      trait(ctx, x0 - 2, yb, x0 + e.l + 6 + ep.l, yb, coul, Math.max(2, Math.floor(e.t / 9)));
    }
    return;
  }

  const longAncien = z.long_ref || nouveau.length;
  const cible = ((x1 - x0) * nouveau.replace(/ /g, "").length) / Math.max(1, longAncien);
  let taille = 8;
  while (taille <= 300) {
    const e = encre(ctx, nouveau, taille + 1);
    if (e.l > cible * 1.02 || e.t > h0 * 0.95) break;
    taille++;
  }
  const e = encre(ctx, nouveau, taille);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  ctx.fillText(nouveau, cx - e.l / 2 - e.g, cy - e.t / 2 - e.h);
  if (z.barree === "croix") {
    const rouge = "rgb(235,20,20)", ep = Math.max(4, Math.floor(e.t / 6)), hx = h0 * 0.75;
    trait(ctx, cx - e.l * 0.35, cy - hx, cx + e.l * 0.35, cy + hx, rouge, ep);
    trait(ctx, cx - e.l * 0.35, cy + hx, cx + e.l * 0.35, cy - hx, rouge, ep);
  } else if (z.barree) {
    const yb = Math.floor(cy + e.t * 0.05);
    trait(ctx, cx - e.l / 2 - 2, yb, cx + e.l / 2 + 2, yb, coul, Math.max(2, Math.floor(e.t / 9)));
  }
}

/** Adresse de la couverture pour ces prix : /covers/<nom>-prix-<vente>-<officiel>.png (nouvelle adresse = pas d'ancienne image en cache). */
export function adresseCouverture(g: Gabarit, prix: number, officiel: number): string {
  const base = g.cover.replace(/\.[a-z]+$/i, "");
  return `${base}-prix-${prix}-${officiel}.png`;
}

/** La couverture actuelle vient-elle de ce gabarit (couverture d'origine ou version déjà redessinée) ? */
export function couvertureDuGabarit(g: Gabarit, cover: string | undefined): boolean {
  if (!cover) return false;
  const c = cover.split("?")[0];
  const base = g.cover.replace(/\.[a-z]+$/i, "");
  return c === g.cover || (c.startsWith(base + "-prix-") && c.endsWith(".png"));
}

async function existe(f: string) {
  try { await access(f); return true; } catch { return false; }
}

/** Fabrique (si besoin) la couverture avec ces prix et renvoie son adresse publique. */
export async function genererCouverture(g: Gabarit, prix: number, officiel: number): Promise<string> {
  const adresse = adresseCouverture(g, prix, officiel);
  const fichier = path.join(DOSSIER_COUVERTURES, path.basename(adresse));
  if (await existe(fichier)) return adresse;
  chargerPolice();
  const fond = await loadImage(await readFile(path.join(DOSSIER_GABARITS, g.id + ".png")));
  const canvas = createCanvas(fond.width, fond.height);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(fond, 0, 0);
  for (const z of g.zones) ecrireZone(ctx, z, z.role === "promo" ? prix : officiel);
  await writeFile(fichier, canvas.toBuffer("image/png"));
  return adresse;
}

type Livre = { id: string; price?: number; originalPrice?: number; cover?: string };

/** Pour chaque guide qui a un gabarit : la couverture suit toujours le prix de vente et le prix officiel enregistrés. */
export async function mettreAJourCouvertures(body: { ebooks: Livre[]; overrides?: Record<string, Partial<Livre>> }) {
  const changees: Record<string, string> = {};
  for (const e of body.ebooks) {
    try {
      const o = body.overrides?.[e.id];
      const cle = o?.cover ? o : e; // là où la couverture est rangée
      const prix = Number(o?.price ?? e.price), officiel = Number(o?.originalPrice ?? e.originalPrice);
      if (!(prix > 0) || !(officiel > prix)) continue;
      // Couverture faite avec un modèle : refaite avec les nouveaux prix.
      const cleM = cleDeCouverture(cle.cover);
      if (cleM) {
        const cfg = await lireConfig(cleM);
        if (!cfg) continue;
        const voulueM = adresseModele(cleM, cfg, prix, officiel);
        if (cle.cover === voulueM) continue;
        const adresseM = await fabriquerCouvertureModele(cleM, cfg, prix, officiel);
        for (const x of [e, o]) if (x && cleDeCouverture(x.cover) === cleM) x.cover = adresseM;
        changees[e.id] = adresseM;
        continue;
      }
      const g = await lireGabarit(e.id);
      if (!g || !couvertureDuGabarit(g, cle.cover)) continue; // couverture remplacée à la main : on n'y touche pas
      const voulue = adresseCouverture(g, prix, officiel);
      const aRanger = [e, o].filter((x): x is Partial<Livre> => !!x && couvertureDuGabarit(g, x.cover) && x.cover !== voulue);
      if (aRanger.length === 0) continue;
      const adresse = await genererCouverture(g, prix, officiel);
      for (const x of aRanger) x.cover = adresse; // la fiche lit la modification (override) avant le guide : les deux suivent
      changees[e.id] = adresse;
    } catch (err) {
      console.warn("[couverture-prix]", e.id, (err as Error).message);
    }
  }
  return changees;
}
