// Couverture automatique : une photo d'illustration est créée à partir du titre du guide
// (moteur gratuit Pollinations ; Agnes si une clé AGNES_API_KEY est posée sur le serveur).
const SANS_TEXTE = "no text, no letters, no words, no logo, no watermark";

function consigne(titre: string, description: string) {
  const sujet = `${titre}. ${description.split(/(?<=[.!?])\s/)[0] || ""}`.slice(0, 300);
  return `Professional realistic photograph illustrating this topic: "${sujet}". African context, Cameroon, bright natural light, vibrant colors, sharp focus, book cover photography, ${SANS_TEXTE}`;
}

async function parAgnes(prompt: string): Promise<Buffer | null> {
  const cle = process.env.AGNES_API_KEY;
  if (!cle) return null;
  try {
    const r = await fetch("https://apihub.agnes-ai.com/v1/images/generations", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${cle}` },
      body: JSON.stringify({ model: "agnes-image-2.5-flash", prompt, size: "1K", ratio: "9:16", extra_body: { response_format: "url" } }),
      signal: AbortSignal.timeout(90_000),
    });
    if (!r.ok) return null;
    const j = await r.json();
    const d = j?.data?.[0];
    if (d?.b64_json) return Buffer.from(d.b64_json, "base64");
    if (d?.url) { const i = await fetch(d.url, { signal: AbortSignal.timeout(60_000) }); if (i.ok) return Buffer.from(await i.arrayBuffer()); }
  } catch { /* moteur suivant */ }
  return null;
}

// Gratuit sans clé : modèle « turbo » seulement, 1 image toutes les 45 s par serveur (sinon réponse 402 « FREE_LIMIT »).
async function parPollinations(prompt: string, graine: number): Promise<Buffer | null | number> {
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=768&height=1024&model=turbo&seed=${graine}`;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(60_000) });
    if (r.status === 402) {
      const j = await r.json().catch(() => null);
      const m = String(j?.error?.message || "").match(/after (d+)s/);
      return m ? Math.min(50, Number(m[1]) + 2) : null;
    }
    if (!r.ok || !(r.headers.get("content-type") || "").startsWith("image/")) return null;
    const b = Buffer.from(await r.arrayBuffer());
    return b.length > 5000 ? b : null;
  } catch { return null; }
}

export type PhotoBanque = { vignette: string; grande: string; source: string; alt?: string };
export type ResultatPhoto = { image: Buffer; rogner: number; par: string } | null;

const RELAIS = (process.env.RELAIS_URL || process.env.NEXT_PUBLIC_RELAIS_URL || "https://relais.smartbookcm.com").replace(/\/$/, "");
const HOTES_BANQUES = /^https:\/\/(images\.pexels\.com|cdn\.pixabay\.com|pixabay\.com|images\.nappy\.co)\//;

/** Télécharge une photo de banque (Pexels, Pixabay, Nappy) : seulement ces adresses-là. */
export async function telechargerPhotoBanque(url: string): Promise<Buffer | null> {
  if (!HOTES_BANQUES.test(url)) return null;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    if (!r.ok || !/^image\/(jpeg|png|webp)/.test(r.headers.get("content-type") || "")) return null;
    const b = Buffer.from(await r.arrayBuffer());
    return b.length > 10_000 && b.length < 15_000_000 ? b : null;
  } catch { return null; }
}

/** Le relais de Smart Book cherche partout : IA (Agnes, FLUX de Cloudflare, Pollinations) + banques (Nappy, Pexels, Pixabay). */
async function parRelais(titre: string, description: string, variante: number) {
  try {
    const r = await fetch(`${RELAIS}/smartlife/photos-couverture`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ titre, description: description.slice(0, 600), variante }),
      signal: AbortSignal.timeout(150_000),
    });
    if (!r.ok) return null;
    const d = await r.json() as { image?: string | null; par?: string; rogner?: number; candidats?: PhotoBanque[] };
    const m = typeof d.image === "string" ? d.image.match(/^data:image\/[a-z]+;base64,(.+)$/) : null;
    return {
      image: m ? Buffer.from(m[1], "base64") : null, par: d.par || "", rogner: Number(d.rogner) || 0,
      candidats: (d.candidats || []).filter((c) => HOTES_BANQUES.test(c.grande || "")).slice(0, 12),
    };
  } catch { return null; }
}

/** Photo du guide : d'abord le relais (IA + banques), sinon nos moteurs à nous. Renvoie aussi les photos de banque à choisir. */
export async function photosDuTitre(titre: string, description: string, graine: number, variante = 0): Promise<{ photo: ResultatPhoto; candidats: PhotoBanque[] }> {
  const rel = await parRelais(titre, description, variante);
  const candidats = rel?.candidats ?? [];
  if (rel?.image) return { photo: { image: rel.image, rogner: rel.rogner, par: rel.par }, candidats };
  const seul = await photoDuTitre(titre, description, graine);
  if (seul) return { photo: seul, candidats };
  for (const c of candidats.slice(0, 3)) {
    const b = await telechargerPhotoBanque(c.grande);
    if (b) return { photo: { image: b, rogner: 0, par: c.source }, candidats };
  }
  return { photo: null, candidats };
}

/** Photo d'illustration du guide, ou null si aucun moteur n'a répondu. `rogner` : marque en bas à couper. */
export async function photoDuTitre(titre: string, description: string, graine: number): Promise<ResultatPhoto> {
  const prompt = consigne(titre, description);
  const a = await parAgnes(prompt);
  if (a) return { image: a, rogner: 0, par: "Agnes" };
  for (let i = 0; i < 2; i++) {
    const p = await parPollinations(prompt, graine + i);
    if (Buffer.isBuffer(p)) return { image: p, rogner: 0.07, par: "Pollinations" };
    if (typeof p !== "number") break;
    await new Promise((ok) => setTimeout(ok, p * 1000)); // limite gratuite : on patiente puis on réessaie
  }
  return null;
}
