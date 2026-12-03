"use client";
// Couverture d'un guide à partir d'un modèle : on choisit le modèle, on écrit les textes,
// on ajoute l'image du livre (ou la 1re page du PDF) ; l'aperçu change en direct.
import { useEffect, useRef, useState } from "react";
import { MODELES_COUVERTURE } from "@/lib/modeles-couverture-liste";

const POINTS_DEFAUT = ["Accès à vie", "Droit de revente", "100 % pratique"];

function texteBrut(html: string) {
  return html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#0?39;/g, "'").replace(/\s+/g, " ").trim();
}
function premierePhrase(t: string) {
  const b = texteBrut(t);
  const m = b.match(/^.{40,220}?[.!?](\s|$)/);
  return (m ? m[0] : b.slice(0, 180)).trim();
}

export default function ChoixModeleCouverture({ adminPassword, ebookId, titre, description, prix, prixOfficiel, coverActuelle, onChoisi }: {
  adminPassword: string;
  ebookId: string;
  titre: string;
  description: string;
  prix: string;
  prixOfficiel: string;
  coverActuelle: string;
  onChoisi: (cover: string) => void;
}) {
  const [ouvert, setOuvert] = useState(false);
  const [modele, setModele] = useState("blanc-vert");
  const [t, setT] = useState(titre);
  const [accroche, setAccroche] = useState(() => premierePhrase(description));
  const [points, setPoints] = useState<string[]>(POINTS_DEFAUT);
  const [bandeau, setBandeau] = useState("Guide pratique");
  const [image, setImage] = useState<Blob | null>(null);
  const [nomImage, setNomImage] = useState("");
  const [image3d, setImage3d] = useState(false);
  const [cle, setCle] = useState("");
  const [imageGardee, setImageGardee] = useState(false);
  const [apercu, setApercu] = useState("");
  const [vignettes, setVignettes] = useState<Record<string, string>>({});
  const [etat, setEtat] = useState<"" | "calcul" | "enregistrement" | "ok" | "erreur">("");
  const [message, setMessage] = useState("");
  const [propositions, setPropositions] = useState<string[] | null>(null);
  const [tousLesModeles, setTousLesModeles] = useState(false);
  const [autoEnCours, setAutoEnCours] = useState(false);
  const [version, setVersion] = useState(0);
  const [envoiPhoto, setEnvoiPhoto] = useState(false);
  const [candidats, setCandidats] = useState<{ vignette: string; grande: string; source: string; alt?: string }[]>([]);
  const [source, setSource] = useState("");
  const [essai, setEssai] = useState(0);
  const minuteur = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Couverture déjà faite avec un modèle : on reprend ses réglages.
  useEffect(() => {
    const m = (coverActuelle || "").match(/\/covers\/modele-([a-f0-9]{12})-/);
    if (!m || !ouvert) return;
    fetch(`/api/admin/couverture-modele?cle=${m[1]}`, { headers: { "x-admin-password": adminPassword } })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d?.config) return;
        setCle(d.cle); setModele(d.config.modele); setT(d.config.titre); setAccroche(d.config.accroche);
        setPoints([...(d.config.points || []), "", "", ""].slice(0, 3)); setBandeau(d.config.bandeau || "Guide pratique");
        setImage3d(!!d.config.image3d); setImageGardee(!!d.aUneImage);
      })
      .catch(() => {});
  }, [coverActuelle, ouvert, adminPassword]);

  function formulaire(apercuSeul: boolean, m = modele) {
    const f = new FormData();
    f.set("modele", m); f.set("titre", t); f.set("accroche", accroche); f.set("points", JSON.stringify(points.filter((p) => p.trim())));
    f.set("bandeau", bandeau); f.set("image3d", image3d ? "1" : "0"); f.set("prix", prix || "0"); f.set("prixOfficiel", prixOfficiel || "0");
    if (cle) f.set("cle", cle);
    if (!imageGardee) f.set("sansImage", "1");
    if (image) f.set("image", image, nomImage || "livre.jpg");
    if (apercuSeul) f.set("apercu", "1");
    return f;
  }

  async function demanderApercu(m: string): Promise<string> {
    const r = await fetch("/api/admin/couverture-modele", { method: "POST", headers: { "x-admin-password": adminPassword }, body: formulaire(true, m) });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "Aperçu impossible");
    return URL.createObjectURL(await r.blob());
  }

  // Aperçu en direct (petite pause après chaque frappe).
  useEffect(() => {
    if (!ouvert) return;
    if (minuteur.current) clearTimeout(minuteur.current);
    minuteur.current = setTimeout(() => {
      setEtat("calcul");
      demanderApercu(modele)
        .then((u) => { setApercu((ancien) => { if (ancien) URL.revokeObjectURL(ancien); return u; }); setEtat(""); })
        .catch((e) => { setEtat("erreur"); setMessage((e as Error).message); });
    }, 600);
    return () => { if (minuteur.current) clearTimeout(minuteur.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ouvert, modele, t, accroche, points, bandeau, image, image3d, prix, prixOfficiel, imageGardee, cle, version]);

  // Petites images des 5 modèles, avec le titre du guide.
  useEffect(() => {
    if (!ouvert) return;
    let fini = false;
    (async () => {
      const ordre = [...(propositions || []), ...MODELES_COUVERTURE.map((m) => m.id).filter((id) => !propositions?.includes(id))];
      for (const id of ordre) {
        try { const u = await demanderApercu(id); if (!fini) setVignettes((v) => ({ ...v, [id]: u })); } catch { /* vignette absente */ }
      }
    })();
    return () => { fini = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ouvert, image, imageGardee, cle, version]);

  // Couverture automatique : le site crée la face du livre à partir du titre, puis propose 7 modèles.
  async function creerAutomatiquement() {
    const leTitre = (t || titre).trim();
    if (!leTitre) { setEtat("erreur"); setMessage("Écrivez d'abord le titre du guide (étape 1 du formulaire)."); return; }
    setOuvert(true); setT(leTitre); setAutoEnCours(true); setEtat(""); setMessage("Création de la couverture à partir du titre… (30 secondes environ)");
    try {
      const f = new FormData();
      f.set("auto", "1"); f.set("titre", leTitre); f.set("description", texteBrut(description)); f.set("variante", String(essai));
      setEssai((n) => n + 1);
      const r = await fetch("/api/admin/couverture-modele", { method: "POST", headers: { "x-admin-password": adminPassword }, body: f });
      const d = await r.json();
      if (!r.ok || !d.cle) throw new Error(d.error || "Création impossible");
      setVignettes({}); setImage(null); setImage3d(false); setImageGardee(true);
      setPropositions(d.propositions); setTousLesModeles(false); setModele(d.propositions[0]); setCle(d.cle);
      setCandidats(d.candidats || []); setSource(d.par || "");
      setMessage(d.avecPhoto ? "Voici 7 couvertures pour ce guide. Choisissez celle qui vous plaît, modifiez les textes si besoin, puis cliquez sur « Utiliser cette couverture »." : "Le moteur d'images n'a pas répondu : la couverture a été faite sans photo. Réessayez avec « Autre photo ».");
    } catch (e) {
      setEtat("erreur"); setMessage((e as Error).message);
    } finally {
      setAutoEnCours(false);
    }
  }

  async function premierePagePdf(fichier: File) {
    setMessage("Lecture de la 1re page du PDF…");
    try {
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      const pdf = await pdfjs.getDocument({ data: await fichier.arrayBuffer() }).promise;
      const page = await pdf.getPage(1);
      const vue = page.getViewport({ scale: 1 });
      const echelle = 1400 / Math.max(vue.width, vue.height);
      const v2 = page.getViewport({ scale: echelle });
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(v2.width); canvas.height = Math.round(v2.height);
      await page.render({ canvasContext: canvas.getContext("2d")!, viewport: v2, canvas } as Parameters<typeof page.render>[0]).promise;
      const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.92));
      if (!blob) throw new Error("Image vide");
      setImage(blob); setNomImage("page1.jpg"); setImage3d(false); setImageGardee(true); setMessage("");
    } catch {
      setMessage("Impossible de lire ce PDF. Envoyez plutôt une image de la couverture.");
    }
  }

  // Remplacer seulement la photo du livre : le titre et le dessin restent.
  async function remplacerPhoto(fichier: File | string) {
    setEnvoiPhoto(true); setEtat(""); setMessage("Remplacement de la photo…");
    try {
      const f = formulaire(false);
      f.delete("sansImage"); f.set("remplacerPhoto", "1");
      if (typeof fichier === "string") f.set("photoUrl", fichier); else f.set("image", fichier, fichier.name);
      const r = await fetch("/api/admin/couverture-modele", { method: "POST", headers: { "x-admin-password": adminPassword }, body: f });
      const d = await r.json();
      if (!r.ok || !d.cle) throw new Error(d.error || "Remplacement impossible");
      setCle(d.cle); setImage(null); setImage3d(false); setImageGardee(true); setVignettes({}); setVersion((v) => v + 1);
      if (typeof fichier === "string") setSource("");
      setMessage("Photo remplacée. Cliquez sur « Utiliser cette couverture » pour la garder.");
    } catch (e) {
      setEtat("erreur"); setMessage((e as Error).message);
    } finally {
      setEnvoiPhoto(false);
    }
  }

  // Remplacer toute la couverture par une image déjà prête (sans modèle).
  async function remplacerTout(fichier: File) {
    if (!ebookId) { setEtat("erreur"); setMessage("Enregistrez d'abord le guide."); return; }
    setEtat("enregistrement"); setMessage("Envoi de votre couverture…");
    try {
      const f = new FormData();
      f.append("ebookId", ebookId); f.append("file", fichier);
      const r = await fetch("/api/admin/upload-cover", { method: "POST", headers: { "x-admin-password": adminPassword }, body: f });
      const d = await r.json();
      if (!r.ok || !d.url) throw new Error(d.error || "Envoi impossible");
      onChoisi(`${d.url}?v=${Date.now()}`);
      setEtat("ok"); setMessage("Votre image remplace toute la couverture. Pensez à enregistrer le guide."); setOuvert(false);
    } catch (e) {
      setEtat("erreur"); setMessage((e as Error).message);
    }
  }

  async function utiliser() {
    setEtat("enregistrement"); setMessage("");
    try {
      const r = await fetch("/api/admin/couverture-modele", { method: "POST", headers: { "x-admin-password": adminPassword }, body: formulaire(false) });
      const d = await r.json();
      if (!r.ok || !d.cover) throw new Error(d.error || "Enregistrement impossible");
      setCle(d.cle); setImage(null); setImageGardee(true);
      onChoisi(d.cover);
      setEtat("ok"); setMessage("Couverture prête. Pensez à enregistrer le guide.");
    } catch (e) {
      setEtat("erreur"); setMessage((e as Error).message);
    }
  }

  const champ = "w-full px-3 py-2 rounded-lg border border-gray-300 text-sm text-gray-900 bg-white focus:outline-none focus:border-green-500";

  if (!ouvert) {
    return (
      <div className="mt-2 space-y-2">
        <button type="button" onClick={() => { void creerAutomatiquement(); }}
          className="w-full px-4 py-3 rounded-xl bg-green-600 hover:bg-green-700 text-white font-bold text-sm">
          Créer la couverture à partir du titre
        </button>
        <button type="button" onClick={() => { setT((x) => x || titre); setOuvert(true); }}
          className="w-full px-4 py-3 rounded-xl border-2 border-dashed border-green-400 bg-green-50 text-green-800 font-bold text-sm hover:bg-green-100">
          Créer la couverture avec un modèle (avec ma propre image)
        </button>
        <label className="block w-full px-4 py-3 rounded-xl border-2 border-gray-900 text-gray-900 font-bold text-sm text-center cursor-pointer hover:bg-gray-50">
          Remplacer toute la couverture par mon image
          <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void remplacerTout(f); e.target.value = ""; }} />
        </label>
        {etat === "ok" && message && <p className="text-xs text-green-700">{message}</p>}
        {etat === "erreur" && message && <p className="text-xs text-red-600">{message}</p>}
      </div>
    );
  }

  const visibles = propositions && !tousLesModeles ? MODELES_COUVERTURE.filter((m) => propositions.includes(m.id)).sort((a, b) => propositions.indexOf(a.id) - propositions.indexOf(b.id)) : MODELES_COUVERTURE;

  return (
    <div className="mt-3 p-4 rounded-2xl border border-green-300 bg-white space-y-4">
      <div className="flex items-center justify-between">
        <p className="font-bold text-gray-900 text-sm">Couverture avec un modèle</p>
        <button type="button" onClick={() => setOuvert(false)} className="text-xs text-gray-500 underline">Fermer</button>
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => { void creerAutomatiquement(); }} disabled={autoEnCours}
          className="px-4 py-2 rounded-lg bg-green-600 hover:bg-green-700 text-white text-xs font-bold disabled:opacity-50">
          {autoEnCours ? "Création en cours…" : propositions ? "Autre photo" : "Créer la couverture à partir du titre"}
        </button>
        {propositions && (
          <button type="button" onClick={() => setTousLesModeles((x) => !x)} className="px-4 py-2 rounded-lg border border-gray-300 text-gray-800 text-xs font-semibold">
            {tousLesModeles ? "Voir les 7 propositions" : `Voir les ${MODELES_COUVERTURE.length} modèles`}
          </button>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <label className={`px-4 py-2 rounded-lg bg-gray-900 text-white text-xs font-bold cursor-pointer ${envoiPhoto ? "opacity-50 pointer-events-none" : ""}`}>
          {envoiPhoto ? "Remplacement…" : "Remplacer la photo (garder le titre et le design)"}
          <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void remplacerPhoto(f); e.target.value = ""; }} />
        </label>
        <label className="px-4 py-2 rounded-lg border-2 border-gray-900 text-gray-900 text-xs font-bold cursor-pointer">
          Remplacer toute la couverture par mon image
          <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void remplacerTout(f); e.target.value = ""; }} />
        </label>
      </div>
      {(autoEnCours || envoiPhoto) && <p className="text-xs text-green-700">{message}</p>}
      {source && !autoEnCours && <p className="text-[11px] text-gray-500">Photo créée par : {source}</p>}
      {candidats.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-gray-700 mb-1">Ou prenez une vraie photo trouvée dans les banques d&apos;images (cliquez pour la mettre sur le livre)</p>
          <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
            {candidats.map((c) => (
              <button key={c.grande} type="button" disabled={envoiPhoto} onClick={() => { void remplacerPhoto(c.grande); }}
                className="relative rounded-lg overflow-hidden border border-gray-200 hover:border-green-600 disabled:opacity-50" title={c.alt || c.source}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={c.vignette} alt={c.alt || c.source} className="w-full aspect-[3/4] object-cover" loading="lazy" />
                <span className="absolute bottom-0 inset-x-0 bg-black/60 text-white text-[10px] px-1 py-0.5">{c.source}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div>
        <p className="text-xs font-semibold text-gray-700 mb-2">1. Choisissez un modèle</p>
        <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 gap-2">
          {visibles.map((m) => (
            <button key={m.id} type="button" onClick={() => setModele(m.id)}
              className={`rounded-xl overflow-hidden border-2 text-left ${modele === m.id ? "border-green-600 ring-2 ring-green-300" : "border-gray-200"}`}>
              {vignettes[m.id]
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={vignettes[m.id]} alt={m.nom} className="w-full aspect-square object-cover" />
                : <div className="w-full aspect-square bg-gray-100 animate-pulse" />}
              <span className="block text-[11px] font-semibold text-gray-800 px-1.5 py-1">{m.nom}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div className="space-y-3">
          <p className="text-xs font-semibold text-gray-700">2. Écrivez les textes</p>
          <label className="block text-xs text-gray-600">Titre
            <input value={t} onChange={(e) => setT(e.target.value)} maxLength={140} className={champ} />
          </label>
          <label className="block text-xs text-gray-600">Phrase d&apos;accroche
            <textarea value={accroche} onChange={(e) => setAccroche(e.target.value)} maxLength={400} rows={3} className={champ} />
          </label>
          <div className="text-xs text-gray-600 space-y-1">Points forts (3 au plus)
            {[0, 1, 2].map((i) => (
              <input key={i} value={points[i] || ""} maxLength={80} placeholder={`Point fort ${i + 1}`} className={champ}
                onChange={(e) => setPoints((p) => { const n = [...p, "", "", ""].slice(0, 3); n[i] = e.target.value; return n; })} />
            ))}
          </div>
          {modele === "guide-pratique" && (
            <label className="block text-xs text-gray-600">Bandeau du haut
              <input value={bandeau} onChange={(e) => setBandeau(e.target.value)} maxLength={40} className={champ} />
            </label>
          )}

          <p className="text-xs font-semibold text-gray-700 pt-1">3. Image du livre</p>
          <div className="flex flex-wrap gap-2">
            <label className="px-3 py-2 rounded-lg bg-gray-900 text-white text-xs font-semibold cursor-pointer">
              Envoyer une image
              <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) { setImage(f); setNomImage(f.name); setImageGardee(true); } e.target.value = ""; }} />
            </label>
            <label className="px-3 py-2 rounded-lg border border-gray-300 text-gray-800 text-xs font-semibold cursor-pointer">
              Prendre la 1re page d&apos;un PDF
              <input type="file" accept="application/pdf" className="hidden"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) premierePagePdf(f); e.target.value = ""; }} />
            </label>
            {(image || imageGardee) && (
              <button type="button" onClick={() => { setImage(null); setImageGardee(false); }} className="px-3 py-2 rounded-lg text-xs text-red-600 underline">Retirer l&apos;image</button>
            )}
          </div>
          <label className="flex items-center gap-2 text-xs text-gray-700">
            <input type="checkbox" checked={image3d} onChange={(e) => setImage3d(e.target.checked)} />
            Mon image est déjà un livre en 3D (fond transparent)
          </label>
          {!image && !imageGardee && <p className="text-[11px] text-gray-500">Sans image, le site dessine un livre vert avec le titre.</p>}
          <p className="text-[11px] text-gray-500">Les prix viennent du formulaire ({prix || "?"} et {prixOfficiel || "?"} FCFA). Ils se mettent à jour tout seuls si vous les changez.</p>
        </div>

        <div>
          <p className="text-xs font-semibold text-gray-700 mb-2">Aperçu {etat === "calcul" && <span className="text-gray-400 font-normal">(mise à jour…)</span>}</p>
          {apercu
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={apercu} alt="Aperçu de la couverture" className="w-full rounded-xl border border-gray-200" />
            : <div className="w-full aspect-square rounded-xl bg-gray-100 animate-pulse" />}
          <button type="button" onClick={utiliser} disabled={etat === "enregistrement" || !t.trim()}
            className="w-full mt-3 px-4 py-3 rounded-xl bg-green-600 hover:bg-green-700 text-white font-bold text-sm disabled:opacity-50">
            {etat === "enregistrement" ? "Fabrication…" : "Utiliser cette couverture"}
          </button>
          {message && !autoEnCours && !envoiPhoto && <p className={`text-xs mt-2 ${etat === "erreur" ? "text-red-600" : "text-green-700"}`}>{message}</p>}
        </div>
      </div>
    </div>
  );
}
