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

/** Photo d'illustration du guide, ou null si aucun moteur n'a répondu. `rogner` : marque en bas à couper. */
export async function photoDuTitre(titre: string, description: string, graine: number): Promise<{ image: Buffer; rogner: number } | null> {
  const prompt = consigne(titre, description);
  const a = await parAgnes(prompt);
  if (a) return { image: a, rogner: 0 };
  for (let i = 0; i < 2; i++) {
    const p = await parPollinations(prompt, graine + i);
    if (Buffer.isBuffer(p)) return { image: p, rogner: 0.07 };
    if (typeof p !== "number") break;
    await new Promise((ok) => setTimeout(ok, p * 1000)); // limite gratuite : on patiente puis on réessaie
  }
  return null;
}
