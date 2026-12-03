// Couvertures faites avec un modèle : on garde leurs réglages (texte, modèle, image du livre)
// pour pouvoir les refaire toutes seules quand un prix change.
import { createHash, randomBytes } from "crypto";
import { readFile, writeFile, mkdir, access } from "fs/promises";
import path from "path";
import { dessinerCouverture, type DonneesCouverture } from "@/lib/modeles-couverture";

const DOSSIER = path.join(process.cwd(), "private", "couvertures-modeles");
const COUVERTURES = path.join(process.cwd(), "public", "covers");

export type ConfigModele = Omit<DonneesCouverture, "image" | "prix" | "prixOfficiel"> & { image?: string };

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

export async function imageDe(cfg: ConfigModele | null): Promise<Buffer | null> {
  if (!cfg?.image || !/^[\w.-]+$/.test(cfg.image)) return null;
  try { return await readFile(path.join(DOSSIER, cfg.image)); } catch { return null; }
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
