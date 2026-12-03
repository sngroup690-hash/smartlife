// Modèles de couverture des guides (1080 × 1080), dessinés par le site.
// L'admin choisit un modèle, écrit le titre, la phrase d'accroche, 3 points forts,
// ajoute l'image du livre : le site fabrique la couverture avec les vrais prix.
import { createCanvas, loadImage, GlobalFonts, type SKRSContext2D, type Image } from "@napi-rs/canvas";
import { readFile } from "fs/promises";
import path from "path";

export type DonneesCouverture = {
  modele: string;
  titre: string;
  accroche: string;
  points: string[];
  bandeau?: string; // ex. « GUIDE PRATIQUE »
  prix: number;
  prixOfficiel: number;
  image?: Buffer | null; // couverture du livre (plate) ou livre déjà en 3D
  image3d?: boolean;
};

export { MODELES_COUVERTURE as MODELES } from "@/lib/modeles-couverture-liste";

const T = 1080;
const ASSETS = path.join(process.cwd(), "assets");
const VERT = "#23a832", VERT_FONCE = "#0f5f22", VERT_CLAIR = "#8cc63f", JAUNE = "#f2d64b", ROUGE = "#e3262b";
let pret = false;
const cache: Record<string, Image> = {};

function polices() {
  if (pret) return;
  for (const p of [500, 600, 700, 800, 900]) GlobalFonts.registerFromPath(path.join(ASSETS, "polices", `Montserrat-${p}.ttf`), `M${p}`);
  pret = true;
}

async function image(fichier: string): Promise<Image> {
  if (!cache[fichier]) cache[fichier] = await loadImage(await readFile(fichier));
  return cache[fichier];
}

// ── Texte ────────────────────────────────────────────────────────────────
type Bloc = { x: number; y: number; w: number; h: number; max: number; min?: number; poids?: number; couleur: string; align?: CanvasTextAlign; interligne?: number; majuscules?: boolean; ombre?: boolean; simuler?: boolean };

function couper(ctx: SKRSContext2D, texte: string, w: number): string[] {
  const lignes: string[] = [];
  for (const para of texte.split("\n")) {
    let l = "";
    for (const mot of para.split(/\s+/).filter(Boolean)) {
      const essai = l ? l + " " + mot : mot;
      if (ctx.measureText(essai).width > w && l) { lignes.push(l); l = mot; } else l = essai;
    }
    if (l) lignes.push(l);
  }
  return lignes;
}

/** Écrit le texte dans la boîte, en le plus grand possible ; renvoie le bas du texte. */
function ecrire(ctx: SKRSContext2D, texte: string, b: Bloc): number {
  const t = (b.majuscules ? texte.toUpperCase() : texte).trim();
  if (!t) return b.y;
  const il = b.interligne ?? 1.12;
  let taille = b.max, lignes: string[] = [];
  for (; taille >= (b.min ?? 12); taille -= 1) {
    ctx.font = `${taille}px M${b.poids ?? 800}`;
    lignes = couper(ctx, t, b.w);
    const large = lignes.some((l) => ctx.measureText(l).width > b.w);
    if (!large && lignes.length * taille * il <= b.h) break;
  }
  if (b.simuler) return b.y + lignes.length * taille * il;
  ctx.fillStyle = b.couleur;
  ctx.textAlign = b.align ?? "left";
  ctx.textBaseline = "top";
  if (b.ombre) { ctx.shadowColor = "rgba(0,0,0,0.35)"; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3; }
  const x = b.align === "center" ? b.x + b.w / 2 : b.align === "right" ? b.x + b.w : b.x;
  lignes.forEach((l, i) => ctx.fillText(l, x, b.y + i * taille * il));
  ctx.shadowColor = "transparent"; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.textAlign = "left";
  return b.y + lignes.length * taille * il;
}

function rect(ctx: SKRSContext2D, x: number, y: number, w: number, h: number, r: number, fond: string, bord?: string) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fond;
  ctx.fill();
  if (bord) { ctx.strokeStyle = bord; ctx.lineWidth = 3; ctx.stroke(); }
}

const fcfa = (n: number, sep: boolean) => (sep ? String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".") : String(n)) + "FCFA";

/** Prix barré : le texte puis une croix rouge (ou un trait). */
function prixBarre(ctx: SKRSContext2D, n: number, cx: number, cy: number, taille: number, couleur: string, croix = true) {
  ctx.font = `${taille}px M800`;
  ctx.fillStyle = couleur; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const t = fcfa(n, true);
  ctx.fillText(t, cx, cy);
  const l = ctx.measureText(t).width;
  ctx.strokeStyle = croix ? ROUGE : couleur; ctx.lineCap = "round";
  if (croix) {
    ctx.lineWidth = Math.max(4, taille / 6);
    const hx = taille * 0.62;
    ctx.beginPath(); ctx.moveTo(cx - l * 0.3, cy - hx); ctx.lineTo(cx + l * 0.3, cy + hx); ctx.moveTo(cx - l * 0.3, cy + hx); ctx.lineTo(cx + l * 0.3, cy - hx); ctx.stroke();
  } else {
    ctx.lineWidth = Math.max(3, taille / 9);
    ctx.beginPath(); ctx.moveTo(cx - l / 2 - 3, cy + 2); ctx.lineTo(cx + l / 2 + 3, cy + 2); ctx.stroke();
  }
  ctx.textAlign = "left"; ctx.textBaseline = "top";
}

function coche(ctx: SKRSContext2D, x: number, y: number, r: number, fond: string) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = fond; ctx.fill();
  ctx.strokeStyle = "#fff"; ctx.lineWidth = r * 0.28; ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.beginPath(); ctx.moveTo(x - r * 0.45, y + r * 0.02); ctx.lineTo(x - r * 0.1, y + r * 0.38); ctx.lineTo(x + r * 0.5, y - r * 0.35); ctx.stroke();
}

function points(ctx: SKRSContext2D, liste: string[], x: number, y: number, w: number, taille: number, couleur: string, puce: string, ecart = 1.55, simuler = false): number {
  let yy = y;
  for (const p of liste.filter((s) => s.trim()).slice(0, 3)) {
    if (!simuler) coche(ctx, x + taille * 0.55, yy + taille * 0.55, taille * 0.55, puce);
    yy = ecrire(ctx, p, { x: x + taille * 1.5, y: yy, w: w - taille * 1.5, h: taille * 2.3, max: taille, min: taille * 0.6, poids: 700, couleur, simuler }) + taille * (ecart - 1.12);
  }
  return yy;
}

// ── Logo, paiements, livre ───────────────────────────────────────────────
async function logo(ctx: SKRSContext2D, cx: number, y: number, w: number, halo = false) {
  const l = await image(path.join(ASSETS, "couvertures", "logo-smartlife.png"));
  if (halo) {
    const h = (w * l.height) / l.width, r = Math.max(w, h) * 0.68;
    const g = ctx.createRadialGradient(cx, y + h / 2, r * 0.2, cx, y + h / 2, r);
    g.addColorStop(0, "rgba(255,255,255,0.95)"); g.addColorStop(0.7, "rgba(255,255,255,0.85)"); g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, y + h / 2, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.drawImage(l, cx - w / 2, y, w, (w * l.height) / l.width);
}

async function paiements(ctx: SKRSContext2D, x: number, y: number, w: number, h: number, fond: string, texte: string) {
  rect(ctx, x, y, w, h, h / 2, fond);
  ecrire(ctx, "Moyens de\npaiement", { x: x + 26, y: y + h * 0.16, w: 170, h: h * 0.7, max: h * 0.33, poids: 700, couleur: texte, interligne: 1.05 });
  rect(ctx, x + 205, y + h * 0.14, w - 220, h * 0.72, h * 0.36, "#ffffff");
  const logos = ["orange-money.png", "mtn-momo.png", "wave.png", "express-union.png", "visa.svg", "mastercard.svg"];
  const zone = w - 250, pas = zone / logos.length, hl = h * 0.56;
  for (let i = 0; i < logos.length; i++) {
    try {
      const im = await image(path.join(process.cwd(), "public", "payment-logos", logos[i]));
      const lw = Math.min(pas * 0.88, (hl * im.width) / im.height);
      const lh = (lw * im.height) / im.width;
      ctx.drawImage(im, x + 222 + i * pas + (pas - lw) / 2, y + (h - lh) / 2, lw, lh);
    } catch { /* logo manquant */ }
  }
}

/** Podium (deux ellipses) sous le livre. */
function podium(ctx: SKRSContext2D, cx: number, y: number, w: number, haut: string, cote: string) {
  ctx.fillStyle = cote; ctx.beginPath(); ctx.ellipse(cx, y + 26, w / 2, w * 0.12, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(cx - w / 2, y, w, 26);
  ctx.fillStyle = haut; ctx.beginPath(); ctx.ellipse(cx, y, w / 2, w * 0.12, 0, 0, Math.PI * 2); ctx.fill();
}

/** Livre en relief à partir d'une couverture plate (ou image déjà en 3D posée telle quelle). Bas du livre en (cx, bas). */
async function livre(ctx: SKRSContext2D, d: DonneesCouverture, cx: number, bas: number, h: number) {
  let im: Image | null = null;
  if (d.image) { try { im = await loadImage(d.image); } catch { im = null; } }
  if (im && d.image3d) {
    const w = Math.min((h * im.width) / im.height, h * 1.1);
    const hh = (w * im.height) / im.width;
    ctx.drawImage(im, cx - w / 2, bas - hh, w, hh);
    return;
  }
  const w = h * 0.7, x = cx - w / 2 + 12, y = bas - h;
  // ombre portée
  ctx.save(); ctx.shadowColor = "rgba(0,0,0,0.45)"; ctx.shadowBlur = 40; ctx.shadowOffsetX = 18; ctx.shadowOffsetY = 18;
  ctx.fillStyle = "#e9e6df"; ctx.fillRect(x + 6, y + 8, w, h - 4); ctx.restore();
  // tranche des pages
  for (let i = 0; i < 5; i++) { ctx.fillStyle = i % 2 ? "#f4f2ec" : "#dcd8cf"; ctx.fillRect(x + w, y + 6 + i * 1.5, 14 - i * 2, h - 12 - i * 3); }
  // couverture
  if (im) {
    const r = Math.max(w / im.width, h / im.height), sw = w / r, sh = h / r;
    ctx.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, x, y, w, h);
  } else {
    const g = ctx.createLinearGradient(x, y, x + w, y + h); g.addColorStop(0, VERT_FONCE); g.addColorStop(1, VERT);
    ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    await logo(ctx, x + w / 2, y + h * 0.07, w * 0.42);
    ecrire(ctx, d.titre, { x: x + w * 0.1, y: y + h * 0.45, w: w * 0.8, h: h * 0.45, max: 64, poids: 900, couleur: "#fff", align: "center", majuscules: true });
  }
  // dos du livre (pli) + reflet
  const dos = ctx.createLinearGradient(x, 0, x + w * 0.09, 0);
  dos.addColorStop(0, "rgba(0,0,0,0.45)"); dos.addColorStop(0.55, "rgba(255,255,255,0.18)"); dos.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = dos; ctx.fillRect(x, y, w * 0.09, h);
  const reflet = ctx.createLinearGradient(x, y, x + w, y + h);
  reflet.addColorStop(0, "rgba(255,255,255,0.14)"); reflet.addColorStop(0.5, "rgba(255,255,255,0)"); reflet.addColorStop(1, "rgba(0,0,0,0.12)");
  ctx.fillStyle = reflet; ctx.fillRect(x, y, w, h);
}

function tache(ctx: SKRSContext2D, cx: number, cy: number, r: number, couleur: string) {
  ctx.fillStyle = couleur; ctx.beginPath();
  for (let i = 0; i <= 14; i++) {
    const a = (i / 14) * Math.PI * 2, rr = r * (0.82 + 0.18 * Math.sin(i * 2.3));
    const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr;
    if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
  }
  ctx.fill();
}

// ── Les modèles ──────────────────────────────────────────────────────────
type Dessin = (ctx: SKRSContext2D, d: DonneesCouverture) => Promise<void>;

const blancVert: Dessin = async (ctx, d) => {
  ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, T, T);
  tache(ctx, 40, 60, 170, "rgba(140,198,63,0.13)"); tache(ctx, 1040, 120, 200, "rgba(140,198,63,0.12)"); tache(ctx, 980, 980, 160, "rgba(140,198,63,0.10)");
  await logo(ctx, T / 2, 30, 150);
  ecrire(ctx, d.titre, { x: 50, y: 205, w: 980, h: 120, max: 66, poids: 900, couleur: VERT, align: "center", majuscules: true, interligne: 1.05 });
  ecrire(ctx, d.accroche, { x: 50, y: 350, w: 490, h: 230, max: 34, min: 18, poids: 500, couleur: "#1d1d1d", align: "center", interligne: 1.2 });
  points(ctx, d.points, 80, 610, 470, 32, ROUGE, ROUGE);
  podium(ctx, 790, 800, 400, "#f1f1f1", "#d7d7d7");
  await livre(ctx, d, 790, 805, 470);
  rect(ctx, 50, 800, 280, 100, 16, JAUNE);
  ecrire(ctx, "Prix Officiel", { x: 70, y: 812, w: 240, h: 30, max: 24, poids: 700, couleur: "#1d1d1d", align: "right" });
  prixBarre(ctx, d.prixOfficiel, 190, 868, 36, "#1d1d1d");
  rect(ctx, 290, 875, 300, 100, 16, JAUNE);
  ecrire(ctx, "Prix promo", { x: 310, y: 886, w: 260, h: 30, max: 24, poids: 600, couleur: "#1d1d1d", align: "right" });
  ecrire(ctx, fcfa(d.prix, false), { x: 310, y: 920, w: 260, h: 50, max: 44, poids: 800, couleur: "#1d1d1d", align: "right" });
  await paiements(ctx, 40, 995, 1000, 70, VERT, "#ffffff");
};

const vagueVerte: Dessin = async (ctx, d) => {
  const g = ctx.createLinearGradient(0, 0, T, T); g.addColorStop(0, VERT_FONCE); g.addColorStop(0.6, VERT); g.addColorStop(1, VERT_CLAIR);
  ctx.fillStyle = g; ctx.fillRect(0, 0, T, T);
  ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.moveTo(560, T); ctx.bezierCurveTo(600, 700, 820, 520, T, 470); ctx.lineTo(T, T); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.12)"; ctx.beginPath(); ctx.moveTo(420, T); ctx.bezierCurveTo(520, 640, 760, 440, T, 380); ctx.lineTo(T, 470); ctx.bezierCurveTo(820, 520, 600, 700, 560, T); ctx.fill();
  await logo(ctx, 900, 40, 160, true);
  await livre(ctx, d, 300, 540, 470);
  ecrire(ctx, d.titre, { x: 50, y: 580, w: 520, h: 190, max: 70, poids: 900, couleur: "#ffffff", majuscules: true, interligne: 1.02, ombre: true });
  ecrire(ctx, d.accroche, { x: 50, y: 790, w: 500, h: 90, max: 24, min: 14, poids: 600, couleur: "#f2fff0", interligne: 1.2 });
  // encadré « Contenus »
  const basPoints = points(ctx, d.points, 645, 650, 365, 29, "#1d1d1d", VERT, 1.75, true);
  rect(ctx, 620, 600, 410, Math.min(270, basPoints - 600 + 14), 20, "#ffffff", VERT);
  rect(ctx, 700, 578, 250, 46, 23, VERT);
  ecrire(ctx, "CONTENUS", { x: 700, y: 588, w: 250, h: 30, max: 26, poids: 800, couleur: "#fff", align: "center" });
  points(ctx, d.points, 645, 650, 365, 29, "#1d1d1d", VERT, 1.75);
  rect(ctx, 50, 890, 240, 90, 14, "#ffffff");
  ecrire(ctx, "NORMAL", { x: 50, y: 898, w: 240, h: 26, max: 20, poids: 700, couleur: "#555", align: "center" });
  prixBarre(ctx, d.prixOfficiel, 170, 948, 32, "#1d1d1d");
  rect(ctx, 310, 890, 260, 90, 14, JAUNE);
  ecrire(ctx, "Prix promo", { x: 310, y: 898, w: 260, h: 26, max: 20, poids: 700, couleur: "#1d1d1d", align: "center" });
  ecrire(ctx, fcfa(d.prix, false), { x: 320, y: 928, w: 240, h: 44, max: 40, poids: 900, couleur: "#1d1d1d", align: "center" });
  await paiements(ctx, 600, 905, 440, 70, VERT_FONCE, "#ffffff");
};

const guidePratique: Dessin = async (ctx, d) => {
  const g = ctx.createLinearGradient(0, 0, 0, T); g.addColorStop(0, "#f3f8ec"); g.addColorStop(1, "#ffffff");
  ctx.fillStyle = g; ctx.fillRect(0, 0, T, T);
  ctx.fillStyle = "rgba(140,198,63,0.18)"; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(420, 0); ctx.lineTo(0, 520); ctx.fill();
  ctx.fillStyle = "rgba(35,168,50,0.10)"; ctx.beginPath(); ctx.moveTo(T, 260); ctx.lineTo(T, 900); ctx.lineTo(640, 900); ctx.fill();
  rect(ctx, 340, 0, 400, 62, 0, VERT);
  ecrire(ctx, (d.bandeau || "Guide pratique"), { x: 340, y: 14, w: 400, h: 36, max: 30, poids: 800, couleur: "#fff", align: "center", majuscules: true });
  podium(ctx, 300, 790, 420, "#ffffff", "#d9e4cf");
  await livre(ctx, d, 300, 795, 600);
  await logo(ctx, 870, 90, 170);
  ecrire(ctx, d.titre, { x: 580, y: 300, w: 460, h: 280, max: 74, poids: 900, couleur: VERT, align: "right", majuscules: true, interligne: 1.02 });
  points(ctx, d.points, 600, 610, 440, 26, VERT_FONCE, VERT, 1.5);
  rect(ctx, 590, 790, 210, 86, 14, "#ffffff", VERT);
  ecrire(ctx, "Prix Officiel", { x: 590, y: 797, w: 210, h: 24, max: 18, poids: 700, couleur: "#555", align: "center" });
  prixBarre(ctx, d.prixOfficiel, 695, 845, 28, "#1d1d1d");
  rect(ctx, 815, 790, 225, 86, 14, JAUNE);
  ecrire(ctx, "Prix promo", { x: 815, y: 797, w: 225, h: 24, max: 18, poids: 700, couleur: "#1d1d1d", align: "center" });
  ecrire(ctx, fcfa(d.prix, false), { x: 825, y: 825, w: 205, h: 42, max: 36, poids: 900, couleur: "#1d1d1d", align: "center" });
  ecrire(ctx, d.accroche, { x: 70, y: 900, w: 940, h: 70, max: 22, min: 13, poids: 600, couleur: "#3d3d3d", align: "center", interligne: 1.2 });
  await paiements(ctx, 240, 990, 600, 70, VERT, "#ffffff");
};

const offreSpeciale: Dessin = async (ctx, d) => {
  ctx.fillStyle = "#f5f2ea"; ctx.fillRect(0, 0, T, T);
  ctx.fillStyle = VERT; ctx.beginPath(); ctx.moveTo(T, 330); ctx.lineTo(T, T); ctx.lineTo(380, T); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(140,198,63,0.55)"; ctx.beginPath(); ctx.moveTo(T, 250); ctx.lineTo(T, 330); ctx.lineTo(380, T); ctx.lineTo(290, T); ctx.closePath(); ctx.fill();
  await logo(ctx, T / 2, 25, 140);
  ecrire(ctx, d.titre, { x: 50, y: 195, w: 600, h: 150, max: 60, poids: 900, couleur: VERT_FONCE, majuscules: true, interligne: 1.03 });
  ecrire(ctx, d.accroche, { x: 680, y: 195, w: 350, h: 210, max: 26, min: 14, poids: 500, couleur: "#2b2b2b", align: "center", interligne: 1.22 });
  podium(ctx, 300, 900, 420, "#ffffff", "#cfd8c2");
  await livre(ctx, d, 300, 905, 520);
  // encadré offre spéciale
  rect(ctx, 650, 440, 360, 250, 22, "#ffffff");
  rect(ctx, 650, 440, 360, 60, 22, VERT);
  ctx.fillStyle = VERT; ctx.fillRect(650, 470, 360, 30);
  ecrire(ctx, "OFFRE SPÉCIALE", { x: 650, y: 455, w: 360, h: 34, max: 30, poids: 900, couleur: "#fff", align: "center" });
  prixBarre(ctx, d.prixOfficiel, 830, 545, 40, "#1d1d1d");
  rect(ctx, 690, 590, 280, 80, 14, JAUNE);
  ecrire(ctx, fcfa(d.prix, false), { x: 700, y: 605, w: 260, h: 54, max: 50, poids: 900, couleur: "#1d1d1d", align: "center" });
  points(ctx, d.points, 660, 720, 380, 28, "#ffffff", ROUGE, 1.6);
  await paiements(ctx, 560, 990, 480, 70, VERT_FONCE, "#ffffff");
};

const dore: Dessin = async (ctx, d) => {
  ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, T, T);
  tache(ctx, 120, 90, 160, "rgba(233,220,176,0.55)"); tache(ctx, 980, 70, 140, "rgba(233,220,176,0.55)");
  ctx.fillStyle = "#d9c583"; ctx.beginPath(); ctx.moveTo(0, 760); ctx.bezierCurveTo(300, 690, 620, 820, T, 640); ctx.lineTo(T, T); ctx.lineTo(0, T); ctx.fill();
  await logo(ctx, T / 2, 25, 150);
  ecrire(ctx, d.titre, { x: 50, y: 230, w: 560, h: 270, max: 92, poids: 900, couleur: "#111", majuscules: true, interligne: 1.0 });
  rect(ctx, 70, 520, 460, 190, 14, "rgba(236,226,190,0.85)", "#b9d6a4");
  ecrire(ctx, d.accroche, { x: 95, y: 540, w: 410, h: 150, max: 30, min: 15, poids: 500, couleur: "#1d1d1d", interligne: 1.2 });
  podium(ctx, 810, 640, 380, "#eceef4", "#c9cddb");
  await livre(ctx, d, 810, 645, 440);
  points(ctx, d.points, 640, 735, 410, 30, "#1d1d1d", "#e0245e", 1.45);
  rect(ctx, 220, 860, 270, 96, 14, JAUNE, "#ffffff");
  ecrire(ctx, "Prix Officiel", { x: 230, y: 868, w: 250, h: 26, max: 22, poids: 700, couleur: "#1d1d1d", align: "right" });
  prixBarre(ctx, d.prixOfficiel, 355, 920, 34, "#1d1d1d", false);
  rect(ctx, 555, 855, 285, 100, 10, JAUNE);
  ecrire(ctx, "Prix promo", { x: 565, y: 865, w: 265, h: 26, max: 22, poids: 600, couleur: "#1d1d1d", align: "right" });
  ecrire(ctx, fcfa(d.prix, false), { x: 565, y: 898, w: 265, h: 48, max: 42, poids: 900, couleur: "#1d1d1d", align: "right" });
  await paiements(ctx, 240, 990, 600, 70, "#8a6d1f", "#ffffff");
};


// ── 10 modèles de plus (03/12, Frank : « ajoute même 15 modèles ») ──────
const remise = (d: DonneesCouverture) => Math.max(0, Math.round((1 - d.prix / d.prixOfficiel) * 100));

/** Pastille ronde « -70 % ». */
function pastille(ctx: SKRSContext2D, cx: number, cy: number, r: number, d: DonneesCouverture, fond = ROUGE, texte = "#fff") {
  ctx.fillStyle = fond; ctx.beginPath();
  for (let i = 0; i <= 32; i++) {
    const a = (i / 32) * Math.PI * 2, rr = i % 2 ? r : r * 0.9;
    const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr;
    if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
  }
  ctx.fill();
  ecrire(ctx, `-${remise(d)}%`, { x: cx - r * 0.8, y: cy - r * 0.42, w: r * 1.6, h: r * 0.6, max: r * 0.55, poids: 900, couleur: texte, align: "center" });
  ecrire(ctx, "aujourd'hui", { x: cx - r * 0.8, y: cy + r * 0.2, w: r * 1.6, h: r * 0.3, max: r * 0.22, poids: 700, couleur: texte, align: "center" });
}

/** Deux cadres de prix côte à côte (officiel barré + promo). */
function deuxPrix(ctx: SKRSContext2D, d: DonneesCouverture, x: number, y: number, w: number, h: number, o: { fond1: string; fond2: string; texte1: string; texte2: string; bord?: string; croix?: boolean; etiquette1?: string; etiquette2?: string }) {
  const l = (w - 14) / 2;
  rect(ctx, x, y, l, h, 14, o.fond1, o.bord);
  ecrire(ctx, o.etiquette1 ?? "Prix Officiel", { x, y: y + h * 0.1, w: l, h: h * 0.28, max: h * 0.22, poids: 700, couleur: o.texte1, align: "center" });
  prixBarre(ctx, d.prixOfficiel, x + l / 2, y + h * 0.66, Math.min(h * 0.34, l / 7.5), o.texte1, o.croix ?? true);
  rect(ctx, x + l + 14, y, l, h, 14, o.fond2);
  ecrire(ctx, o.etiquette2 ?? "Prix promo", { x: x + l + 14, y: y + h * 0.1, w: l, h: h * 0.28, max: h * 0.22, poids: 700, couleur: o.texte2, align: "center" });
  ecrire(ctx, fcfa(d.prix, false), { x: x + l + 24, y: y + h * 0.4, w: l - 20, h: h * 0.5, max: h * 0.44, poids: 900, couleur: o.texte2, align: "center" });
}

async function imageFloue(ctx: SKRSContext2D, d: DonneesCouverture, voile: string) {
  let im: Image | null = null;
  if (d.image) { try { im = await loadImage(d.image); } catch { im = null; } }
  if (im) {
    const r = Math.max(T / im.width, T / im.height);
    ctx.save(); ctx.filter = "blur(22px)";
    ctx.drawImage(im, (T - im.width * r) / 2 - 40, (T - im.height * r) / 2 - 40, im.width * r + 80, im.height * r + 80);
    ctx.restore();
  } else {
    const g = ctx.createLinearGradient(0, 0, T, T); g.addColorStop(0, VERT_FONCE); g.addColorStop(1, "#011a14");
    ctx.fillStyle = g; ctx.fillRect(0, 0, T, T);
  }
  ctx.fillStyle = voile; ctx.fillRect(0, 0, T, T);
}

const nuitVerte: Dessin = async (ctx, d) => {
  const g = ctx.createRadialGradient(T / 2, 420, 60, T / 2, 420, 760); g.addColorStop(0, "#0b3d2e"); g.addColorStop(1, "#011a14");
  ctx.fillStyle = g; ctx.fillRect(0, 0, T, T);
  ctx.strokeStyle = "rgba(255,212,0,0.35)"; ctx.lineWidth = 2; ctx.strokeRect(28, 28, T - 56, T - 56);
  await logo(ctx, T / 2, 50, 130, true);
  ecrire(ctx, d.titre, { x: 60, y: 210, w: 960, h: 140, max: 64, poids: 900, couleur: "#ffffff", align: "center", majuscules: true, interligne: 1.03 });
  ecrire(ctx, d.accroche, { x: 160, y: 365, w: 760, h: 80, max: 26, min: 14, poids: 500, couleur: "#cfe9dc", align: "center", interligne: 1.2 });
  podium(ctx, 330, 850, 380, "#1c5a44", "#0b3d2e");
  await livre(ctx, d, 330, 855, 420);
  points(ctx, d.points, 600, 500, 430, 28, "#ffffff", "#FFD400", 1.6);
  deuxPrix(ctx, d, 590, 720, 440, 110, { fond1: "rgba(255,255,255,0.1)", fond2: "#FFD400", texte1: "#ffffff", texte2: "#011a14", bord: "#FFD400" });
  await paiements(ctx, 240, 985, 600, 70, "#FFD400", "#011a14");
};

const rougePromo: Dessin = async (ctx, d) => {
  ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, T, T);
  const g = ctx.createLinearGradient(0, 0, T, 0); g.addColorStop(0, "#c8102e"); g.addColorStop(1, "#ff6a13");
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(T, 0); ctx.lineTo(T, 300); ctx.lineTo(0, 400); ctx.fill();
  await logo(ctx, 130, 30, 130, true);
  ecrire(ctx, d.titre, { x: 260, y: 50, w: 780, h: 230, max: 66, poids: 900, couleur: "#ffffff", majuscules: true, interligne: 1.03, ombre: true });
  podium(ctx, 330, 900, 420, "#f2f2f2", "#d9d9d9");
  await livre(ctx, d, 330, 905, 520);
  pastille(ctx, 950, 380, 82, d, "#FFD400", "#c8102e");
  ecrire(ctx, d.accroche, { x: 630, y: 470, w: 400, h: 160, max: 28, min: 14, poids: 600, couleur: "#222", interligne: 1.2 });
  points(ctx, d.points, 630, 640, 400, 28, "#222", "#c8102e", 1.55);
  deuxPrix(ctx, d, 620, 800, 420, 110, { fond1: "#f3f3f3", fond2: "#c8102e", texte1: "#222", texte2: "#ffffff" });
  await paiements(ctx, 440, 990, 600, 70, "#c8102e", "#ffffff");
};

const bleuPro: Dessin = async (ctx, d) => {
  ctx.fillStyle = "#0d2b52"; ctx.fillRect(0, 0, T, T);
  ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.moveTo(0, 640); ctx.bezierCurveTo(320, 560, 700, 760, T, 600); ctx.lineTo(T, T); ctx.lineTo(0, T); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.06)"; ctx.beginPath(); ctx.arc(900, 160, 260, 0, Math.PI * 2); ctx.fill();
  await logo(ctx, 900, 40, 140, true);
  ecrire(ctx, d.titre, { x: 60, y: 70, w: 520, h: 260, max: 70, poids: 900, couleur: "#ffffff", majuscules: true, interligne: 1.02 });
  ecrire(ctx, d.accroche, { x: 60, y: 350, w: 560, h: 120, max: 26, min: 14, poids: 500, couleur: "#cfe0f5", interligne: 1.22 });
  points(ctx, d.points, 60, 490, 560, 28, "#ffffff", "#2f9bff", 1.5);
  podium(ctx, 820, 790, 360, "#eef3fa", "#c9d6e8");
  await livre(ctx, d, 820, 795, 560);
  deuxPrix(ctx, d, 60, 800, 560, 120, { fond1: "#eef3fa", fond2: "#2f9bff", texte1: "#0d2b52", texte2: "#ffffff" });
  await paiements(ctx, 240, 985, 600, 70, "#0d2b52", "#ffffff");
};

const fondFlou: Dessin = async (ctx, d) => {
  await imageFloue(ctx, d, "rgba(0,20,10,0.55)");
  await logo(ctx, T / 2, 30, 130, true);
  ecrire(ctx, d.titre, { x: 60, y: 200, w: 960, h: 150, max: 68, poids: 900, couleur: "#ffffff", align: "center", majuscules: true, interligne: 1.03, ombre: true });
  await livre(ctx, d, T / 2, 820, 440);
  ecrire(ctx, d.accroche, { x: 60, y: 380, w: 260, h: 260, max: 26, min: 14, poids: 600, couleur: "#ffffff", interligne: 1.22 });
  points(ctx, d.points, 760, 400, 280, 26, "#ffffff", VERT_CLAIR, 1.7);
  deuxPrix(ctx, d, 220, 845, 640, 110, { fond1: "rgba(255,255,255,0.92)", fond2: JAUNE, texte1: "#1d1d1d", texte2: "#1d1d1d" });
  await paiements(ctx, 240, 990, 600, 70, VERT, "#ffffff");
};

const partage: Dessin = async (ctx, d) => {
  ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, T, T);
  ctx.fillStyle = VERT_FONCE; ctx.fillRect(0, 0, 520, T);
  ctx.fillStyle = VERT_CLAIR; ctx.fillRect(520, 0, 12, T);
  await logo(ctx, 260, 40, 140, true);
  ecrire(ctx, d.titre, { x: 50, y: 250, w: 430, h: 330, max: 66, poids: 900, couleur: "#ffffff", majuscules: true, interligne: 1.02 });
  ecrire(ctx, d.accroche, { x: 50, y: 600, w: 430, h: 150, max: 24, min: 14, poids: 500, couleur: "#d8f0dc", interligne: 1.25 });
  points(ctx, d.points, 50, 770, 440, 26, "#ffffff", VERT_CLAIR, 1.55);
  podium(ctx, 800, 640, 380, "#f1f1f1", "#d8d8d8");
  await livre(ctx, d, 800, 645, 500);
  deuxPrix(ctx, d, 580, 730, 450, 110, { fond1: "#ffffff", fond2: JAUNE, texte1: "#1d1d1d", texte2: "#1d1d1d", bord: VERT });
  await paiements(ctx, 570, 990, 470, 70, VERT, "#ffffff");
};

const jauneNoir: Dessin = async (ctx, d) => {
  ctx.fillStyle = "#FFD400"; ctx.fillRect(0, 0, T, T);
  ctx.fillStyle = "#111111"; ctx.beginPath(); ctx.moveTo(0, T); ctx.lineTo(0, 700); ctx.lineTo(T, 470); ctx.lineTo(T, T); ctx.fill();
  await logo(ctx, 940, 30, 120, true);
  ecrire(ctx, d.titre, { x: 50, y: 60, w: 760, h: 250, max: 84, poids: 900, couleur: "#111111", majuscules: true, interligne: 0.98 });
  ecrire(ctx, d.accroche, { x: 50, y: 330, w: 520, h: 130, max: 26, min: 14, poids: 600, couleur: "#222", interligne: 1.2 });
  await livre(ctx, d, 800, 760, 440);
  points(ctx, d.points, 60, 715, 500, 26, "#ffffff", "#FFD400", 1.45);
  deuxPrix(ctx, d, 50, 850, 560, 105, { fond1: "#2a2a2a", fond2: "#FFD400", texte1: "#ffffff", texte2: "#111111", croix: true });
  await paiements(ctx, 620, 990, 420, 70, "#FFD400", "#111111");
};

const pastelRose: Dessin = async (ctx, d) => {
  const g = ctx.createLinearGradient(0, 0, T, T); g.addColorStop(0, "#fde7ef"); g.addColorStop(1, "#ffffff");
  ctx.fillStyle = g; ctx.fillRect(0, 0, T, T);
  tache(ctx, 960, 140, 190, "rgba(233,30,99,0.10)"); tache(ctx, 100, 900, 170, "rgba(233,30,99,0.08)");
  await logo(ctx, T / 2, 30, 140);
  ecrire(ctx, d.titre, { x: 60, y: 205, w: 960, h: 130, max: 62, poids: 900, couleur: "#c2185b", align: "center", majuscules: true, interligne: 1.03 });
  podium(ctx, 760, 820, 400, "#ffffff", "#f3c6d6");
  await livre(ctx, d, 760, 825, 480);
  ecrire(ctx, d.accroche, { x: 60, y: 370, w: 460, h: 190, max: 28, min: 14, poids: 500, couleur: "#3a2a30", interligne: 1.25 });
  points(ctx, d.points, 60, 590, 460, 28, "#3a2a30", "#e91e63", 1.6);
  deuxPrix(ctx, d, 60, 820, 440, 110, { fond1: "#ffffff", fond2: "#e91e63", texte1: "#3a2a30", texte2: "#ffffff", bord: "#f3c6d6" });
  await paiements(ctx, 240, 990, 600, 70, "#c2185b", "#ffffff");
};

const terre: Dessin = async (ctx, d) => {
  const g = ctx.createLinearGradient(0, 0, 0, T); g.addColorStop(0, "#f6efe3"); g.addColorStop(1, "#e9dcc4");
  ctx.fillStyle = g; ctx.fillRect(0, 0, T, T);
  ctx.fillStyle = "#7a4a1d"; ctx.beginPath(); ctx.moveTo(0, 820); ctx.bezierCurveTo(260, 760, 560, 880, T, 780); ctx.lineTo(T, T); ctx.lineTo(0, T); ctx.fill();
  ctx.fillStyle = "#3f7d20"; ctx.beginPath(); ctx.moveTo(0, 860); ctx.bezierCurveTo(300, 800, 640, 920, T, 830); ctx.lineTo(T, T); ctx.lineTo(0, T); ctx.fill();
  await logo(ctx, 150, 30, 130);
  ecrire(ctx, d.titre, { x: 290, y: 50, w: 740, h: 200, max: 70, poids: 900, couleur: "#5a3412", majuscules: true, interligne: 1.02 });
  podium(ctx, 310, 760, 380, "#fffaf0", "#d8c7a6");
  await livre(ctx, d, 310, 765, 470);
  ecrire(ctx, d.accroche, { x: 580, y: 290, w: 450, h: 150, max: 27, min: 14, poids: 500, couleur: "#3b2a18", interligne: 1.22 });
  points(ctx, d.points, 580, 460, 450, 28, "#3b2a18", "#3f7d20", 1.55);
  deuxPrix(ctx, d, 580, 640, 450, 110, { fond1: "#fffaf0", fond2: "#e0a526", texte1: "#3b2a18", texte2: "#2b1a08", bord: "#d8c7a6" });
  await paiements(ctx, 240, 990, 600, 70, "#5a3412", "#ffffff");
};

const minimalBlanc: Dessin = async (ctx, d) => {
  ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, T, T);
  ctx.strokeStyle = VERT; ctx.lineWidth = 3; ctx.strokeRect(40, 40, T - 80, T - 80);
  await logo(ctx, T / 2, 60, 120);
  podium(ctx, T / 2, 560, 360, "#f4f4f4", "#e0e0e0");
  await livre(ctx, d, T / 2, 565, 340);
  ecrire(ctx, d.titre, { x: 90, y: 610, w: 900, h: 120, max: 56, poids: 900, couleur: "#111", align: "center", majuscules: true, interligne: 1.03 });
  ecrire(ctx, d.accroche, { x: 140, y: 740, w: 800, h: 70, max: 24, min: 13, poids: 500, couleur: "#555", align: "center", interligne: 1.2 });
  deuxPrix(ctx, d, 250, 820, 580, 100, { fond1: "#ffffff", fond2: VERT, texte1: "#111", texte2: "#ffffff", bord: "#dddddd" });
  await paiements(ctx, 240, 945, 600, 64, VERT, "#ffffff");
};

const badgeVert: Dessin = async (ctx, d) => {
  const g = ctx.createLinearGradient(0, 0, T, T); g.addColorStop(0, VERT_CLAIR); g.addColorStop(1, VERT);
  ctx.fillStyle = g; ctx.fillRect(0, 0, T, T);
  ctx.fillStyle = "rgba(255,255,255,0.12)"; for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(120 + i * 180, 1000 - (i % 2) * 60, 90, 0, Math.PI * 2); ctx.fill(); }
  const basTitre = ecrire(ctx, d.titre, { x: 280, y: 80, w: 720, h: 220, max: 64, poids: 900, couleur: VERT_FONCE, majuscules: true, interligne: 1.03, simuler: true });
  rect(ctx, 40, 40, T - 80, Math.max(200, basTitre - 40 + 40), 30, "#ffffff");
  await logo(ctx, 150, 60, 130);
  ecrire(ctx, d.titre, { x: 280, y: 80, w: 720, h: 220, max: 64, poids: 900, couleur: VERT_FONCE, majuscules: true, interligne: 1.03 });
  podium(ctx, 330, 900, 400, "#ffffff", "#cfe8c0");
  await livre(ctx, d, 330, 905, 500);
  pastille(ctx, 560, 420, 85, d);
  ecrire(ctx, d.accroche, { x: 620, y: 520, w: 420, h: 120, max: 25, min: 14, poids: 600, couleur: "#ffffff", interligne: 1.22 });
  points(ctx, d.points, 620, 650, 420, 27, "#ffffff", VERT_FONCE, 1.5);
  deuxPrix(ctx, d, 610, 850, 430, 110, { fond1: "#ffffff", fond2: JAUNE, texte1: "#1d1d1d", texte2: "#1d1d1d" });
  await paiements(ctx, 440, 985, 600, 70, VERT_FONCE, "#ffffff");
};

const DESSINS: Record<string, Dessin> = {
  "blanc-vert": blancVert, "vague-verte": vagueVerte, "guide-pratique": guidePratique, "offre-speciale": offreSpeciale, dore,
  "nuit-verte": nuitVerte, "rouge-promo": rougePromo, "bleu-pro": bleuPro, "fond-flou": fondFlou, partage, "jaune-noir": jauneNoir,
  "pastel-rose": pastelRose, terre, "minimal-blanc": minimalBlanc, "badge-vert": badgeVert,
};

/** Fabrique la couverture et renvoie l'image PNG. */
export async function dessinerCouverture(d: DonneesCouverture, largeur = T): Promise<Buffer> {
  polices();
  const canvas = createCanvas(largeur, largeur);
  const ctx = canvas.getContext("2d");
  if (largeur !== T) ctx.scale(largeur / T, largeur / T);
  await (DESSINS[d.modele] || blancVert)(ctx, d);
  return canvas.toBuffer("image/png");
}

/** Face avant d'un livre (couverture plate 700 × 1000) faite à partir du titre et d'une photo. */
export async function dessinerFaceLivre(titre: string, photo: Buffer | null, variante = 0, rogner = 0): Promise<Buffer> {
  polices();
  const W = 700, H = 1000;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");
  const fonds = [["#011A14", "#0B3D2E"], ["#0f5f22", "#23a832"], ["#1b1b1b", "#3a3a3a"]][variante % 3];
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, fonds[1]); g.addColorStop(1, fonds[0]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // Photo en haut, fondue dans le bas vert
  const haut = 600;
  if (photo) {
    try {
      const im = await loadImage(photo);
      const ih = im.height * (1 - rogner);
      const r = Math.max(W / im.width, haut / ih), sw = W / r, sh = haut / r;
      ctx.drawImage(im, (im.width - sw) / 2, (ih - sh) * 0.3, sw, sh, 0, 0, W, haut); // garde le haut (visages)
    } catch { /* sans photo */ }
  }
  const fondu = ctx.createLinearGradient(0, haut - 240, 0, haut + 10);
  fondu.addColorStop(0, "rgba(0,0,0,0)"); fondu.addColorStop(1, fonds[0]);
  ctx.fillStyle = fondu; ctx.fillRect(0, haut - 240, W, 250);
  ctx.fillStyle = fonds[0]; ctx.fillRect(0, haut, W, H - haut);
  // Logo en haut
  await logo(ctx, 80, 22, 96, true); // petit, dans le coin : ne cache pas un visage
  // Bandeau jaune
  ctx.font = "26px M800";
  const lb = ctx.measureText("GUIDE PRATIQUE").width + 50;
  rect(ctx, (W - lb) / 2, 520, lb, 52, 26, "#FFD400");
  ecrire(ctx, "GUIDE PRATIQUE", { x: (W - lb) / 2, y: 532, w: lb, h: 30, max: 26, poids: 800, couleur: "#011A14", align: "center" });
  // Titre
  ecrire(ctx, titre, { x: 50, y: 600, w: W - 100, h: 300, max: 76, min: 30, poids: 900, couleur: "#ffffff", align: "center", majuscules: true, interligne: 1.04, ombre: true });
  // Filet et signature
  ctx.fillStyle = "#FFD400"; ctx.fillRect(W / 2 - 60, 925, 120, 5);
  ecrire(ctx, "SMART LIFE", { x: 0, y: 945, w: W, h: 30, max: 24, poids: 700, couleur: "#cfe9d8", align: "center" });
  return canvas.toBuffer("image/jpeg", 90);
}
