// Couvertures faites avec un modèle : on garde leurs réglages (texte, modèle, image du livre)
// pour pouvoir les refaire toutes seules quand un prix change.
import { createHash, randomBytes } from "crypto";
import { readFile, writeFile, mkdir, access } from "fs/promises";
import path from "path";
import { dessinerCouverture, dessinerFaceLivre, type DonneesCouverture } from "@/lib/modeles-couverture";

const DOSSIER = path.join(process.cwd(), "private", "couvertures-modeles");
const COUVERTURES = path.join(process.cwd(), "public", "covers");

/** Face du livre dessinée par le site (titre + photo) : on garde la photo pour pouvoir la remplacer ou changer le titre. */
export type FaceLivre = { titre: string; photo?: string; variante: number; rogner: number };
export type ConfigModele = Omit<DonneesCouverture, "image" | "prix" | "prixOfficiel"> & { image?: string; face?: FaceLivre };

export const nouvelleCle = () => randomBytes(6).toString("hex");
const cleValide = (c: string) => /^[a-f0-9]{12}$/.test(c);

export async function lireConfig(cle: string): Promise<ConfigModele | null> {
  if (!cleValide(cle)) return null;
  try { return JSON.parse(await readFile(path.join(DOSSIER, cle + ".json"), "utf-8")); } catch { return null; }
}

export async function enregistrerConfig(cle: string, cfg: ConfigModele) {
  await mkdir(DOSSIER, { recursive: true });
  await writeFile(path.join(DOSSIER, cle + ".json"), JSON.stringify(cfg, null, 2));
}

export async function enregistrerImage(cle: string, donnees: Buffer, ext: string): Promise<string> {
  await mkdir(DOSSIER, { recursive: true });
  const nom = `${cle}-livre-${Date.now()}.${ext}`;
  await writeFile(path.join(DOSSIER, nom), donnees);
  return nom;
}

async function fichierGarde(nom: string | undefined): Promise<Buffer | null> {
  if (!nom || !/^[\w.-]+$/.test(nom)) return null;
  try { return await readFile(path.join(DOSSIER, nom)); } catch { return null; }
}

export async function imageDe(cfg: ConfigModele | null): Promise<Buffer | null> {
  return fichierGarde(cfg?.image);
}

/** Redessine la face du livre (nouvelle photo et/ou nouveau titre) et la garde comme image du livre. */
export async function refaireFace(cle: string, cfg: ConfigModele, titre: string, photo?: { donnees: Buffer; ext: string }): Promise<ConfigModele> {
  const face: FaceLivre = cfg.face ? { ...cfg.face } : { titre, variante: 0, rogner: 0 };
  if (photo) { face.photo = await enregistrerImage(cle, photo.donnees, photo.ext); face.rogner = 0; }
  face.titre = titre;
  const png = await dessinerFaceLivre(titre, await fichierGarde(face.photo), face.variante, face.rogner);
  return { ...cfg, image: await enregistrerImage(cle, png, "jpg"), face, image3d: false };
}

/** Face à jour pour un aperçu (titre changé) sans rien enregistrer. */
export async function faceApercu(cfg: ConfigModele | null, titre: string): Promise<Buffer | null> {
  if (!cfg?.face || cfg.face.titre === titre) return imageDe(cfg);
  return dessinerFaceLivre(titre, await fichierGarde(cfg.face.photo), cfg.face.variante, cfg.face.rogner);
}

/** Prix officiel cohérent même s'il n'est pas encore rempli (la couverture sera refaite à l'enregistrement). */
export function prixAffiches(prix: number, officiel: number) {
  const p = prix > 0 ? prix : 3000;
  const o = officiel > p ? officiel : Math.ceil((p * 3) / 1000) * 1000;
  return { prix: p, officiel: o };
}

const empreinte = (cfg: ConfigModele) => createHash("sha1").update(JSON.stringify(cfg)).digest("hex").slice(0, 8);

export function adresseModele(cle: string, cfg: ConfigModele, prix: number, officiel: number) {
  const a = prixAffiches(prix, officiel);
  return `/covers/modele-${cle}-${a.prix}-${a.officiel}-${empreinte(cfg)}.png`;
}

/** Clé du modèle si cette couverture a été faite avec un modèle. */
export function cleDeCouverture(cover: string | undefined): string | null {
  const m = (cover || "").split("?")[0].match(/^\/covers\/modele-([a-f0-9]{12})-\d+-\d+-[a-f0-9]{8}\.png$/);
  return m ? m[1] : null;
}

/** Fabrique (si besoin) la couverture et renvoie son adresse publique. */
export async function fabriquerCouvertureModele(cle: string, cfg: ConfigModele, prix: number, officiel: number): Promise<string> {
  const adresse = adresseModele(cle, cfg, prix, officiel);
  const fichier = path.join(COUVERTURES, path.basename(adresse));
  try { await access(fichier); return adresse; } catch { /* à fabriquer */ }
  const a = prixAffiches(prix, officiel);
  const png = await dessinerCouverture({ ...cfg, prix: a.prix, prixOfficiel: a.officiel, image: await imageDe(cfg) });
  await writeFile(fichier, png);
  return adresse;
}
