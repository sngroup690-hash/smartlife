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

const DESSINS: Record<string, Dessin> = { "blanc-vert": blancVert, "vague-verte": vagueVerte, "guide-pratique": guidePratique, "offre-speciale": offreSpeciale, dore };

/** Fabrique la couverture et renvoie l'image PNG. */
export async function dessinerCouverture(d: DonneesCouverture, largeur = T): Promise<Buffer> {
  polices();
  const canvas = createCanvas(largeur, largeur);
  const ctx = canvas.getContext("2d");
  if (largeur !== T) ctx.scale(largeur / T, largeur / T);
  await (DESSINS[d.modele] || blancVert)(ctx, d);
  return canvas.toBuffer("image/png");
}
