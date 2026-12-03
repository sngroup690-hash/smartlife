"use client";

import { useEffect, useMemo, useState } from "react";
import { BookOpen, Play, Search, ChevronDown, ChevronUp, Loader2, RefreshCw, CheckCircle } from "lucide-react";
import { useCatalogueStore } from "@/lib/catalogue-store";
import { ebooks as STATIC_EBOOKS } from "@/lib/data";
import { FORMATIONS as STATIC_FORMATIONS } from "@/lib/formations-data";

type Compte = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  hasPassword: boolean;
  ebooksAchetes?: string[];
  formationsAchetees?: string[];
};

function lienWhatsApp(telephone: string, message: string) {
  let n = (telephone || "").replace(/\D/g, "");
  if (n.length === 9 && n.startsWith("6")) n = "237" + n;
  return `https://wa.me/${n}?text=${encodeURIComponent(message)}`;
}

const PAR_PAGE = 50;

export default function Acheteurs({ adminPassword }: { adminPassword: string }) {
  const catalogue = useCatalogueStore();
  const [comptes, setComptes] = useState<Compte[] | null>(null);
  const [erreur, setErreur] = useState("");
  const [recherche, setRecherche] = useState("");
  const [ouvert, setOuvert] = useState<string | null>(null);
  const [vue, setVue] = useState<"acheteurs" | "sans_achat">("acheteurs");
  const [nbAffiches, setNbAffiches] = useState(PAR_PAGE);

  function lire() {
    return fetch("/api/admin/users", { headers: { "x-admin-password": adminPassword } })
      .then((r) => r.json())
      .then((d) => {
        if (!Array.isArray(d.users)) { setErreur(d.error || "Impossible de charger les comptes."); setComptes([]); return; }
        // Le fichier est rangé dans l'ordre d'inscription : on le retourne pour voir les plus récents en haut.
        setComptes([...d.users].reverse());
      })
      .catch(() => { setErreur("Impossible de charger les comptes."); setComptes([]); });
  }
  function charger() { setComptes(null); setErreur(""); lire(); }

  useEffect(() => { lire(); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminPassword]);

  const titresEbooks = useMemo(() => {
    const m: Record<string, string> = {};
    STATIC_EBOOKS.forEach((e) => { m[e.id] = (catalogue.ebookOverrides[e.id]?.title as string | undefined) ?? e.title; });
    catalogue.ebooks.forEach((e) => { m[e.id] = e.title; });
    return m;
  }, [catalogue.ebooks, catalogue.ebookOverrides]);

  const titresFormations = useMemo(() => {
    const m: Record<string, string> = {};
    STATIC_FORMATIONS.forEach((f) => { m[f.id] = (catalogue.formationOverrides[f.id]?.titre as string | undefined) ?? f.titre; });
    catalogue.formations.forEach((f) => { m[f.id] = f.titre; });
    return m;
  }, [catalogue.formations, catalogue.formationOverrides]);

  if (comptes === null) {
    return <div className="flex items-center gap-2 text-gray-600 text-sm py-10 justify-center"><Loader2 size={16} className="animate-spin" /> Chargement des comptes…</div>;
  }

  const aAchete = (u: Compte) => (u.ebooksAchetes?.length || 0) + (u.formationsAchetees?.length || 0) > 0;
  const acheteurs = comptes.filter(aAchete);
  const sansAchat = comptes.filter((u) => !aAchete(u));
  const ebooksVendus = comptes.reduce((s, u) => s + (u.ebooksAchetes?.length || 0), 0);
  const formationsVendues = comptes.reduce((s, u) => s + (u.formationsAchetees?.length || 0), 0);

  const q = recherche.trim().toLowerCase();
  const correspond = (u: Compte) => !q
    || `${u.firstName} ${u.lastName}`.toLowerCase().includes(q)
    || (u.email || "").toLowerCase().includes(q)
    || (u.phone || "").replace(/\D/g, "").includes(q.replace(/\D/g, "") || "§");
  const liste = (vue === "acheteurs" ? acheteurs : sansAchat).filter(correspond);
  const visibles = liste.slice(0, nbAffiches);

  return (
    <div>
      <div className="flex items-start justify-between gap-3 mb-5 flex-wrap">
        <div>
          <h2 className="text-gray-900 font-bold text-lg">Acheteurs</h2>
          <p className="text-gray-600 text-sm">Tous les comptes clients du site, les plus récents en haut.</p>
        </div>
        <button onClick={() => charger()} className="flex items-center gap-2 px-4 py-2 border border-gray-200 hover:bg-green-50 text-gray-700 rounded-xl text-sm font-semibold"><RefreshCw size={14} /> Actualiser</button>
      </div>

      {erreur && <p className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-sm">{erreur}</p>}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
        {[
          { label: "Comptes créés", value: comptes.length, color: "text-gray-900" },
          { label: "Ont acheté", value: acheteurs.length, color: "text-green-700" },
          { label: "Ebooks vendus", value: ebooksVendus, color: "text-amber-600" },
          { label: "Formations vendues", value: formationsVendues, color: "text-emerald-600" },
        ].map((s) => (
          <div key={s.label} className="p-4 bg-white border border-gray-200 rounded-2xl text-center">
            <div className={`text-2xl font-bold ${s.color}`}>{s.value}</div>
            <div className="text-gray-600 text-xs font-semibold">{s.label}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 mb-3">
        <button onClick={() => { setVue("acheteurs"); setNbAffiches(PAR_PAGE); }} className={`px-4 py-2 rounded-xl text-sm font-bold ${vue === "acheteurs" ? "bg-green-600 text-white" : "bg-white border border-gray-200 text-gray-700"}`}>Ont acheté ({acheteurs.length})</button>
        <button onClick={() => { setVue("sans_achat"); setNbAffiches(PAR_PAGE); }} className={`px-4 py-2 rounded-xl text-sm font-bold ${vue === "sans_achat" ? "bg-green-600 text-white" : "bg-white border border-gray-200 text-gray-700"}`}>Inscrits sans achat ({sansAchat.length})</button>
      </div>

      <div className="relative mb-5">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
        <input value={recherche} onChange={(e) => { setRecherche(e.target.value); setNbAffiches(PAR_PAGE); }} placeholder="Rechercher par nom, email ou téléphone…"
          className="w-full pl-9 pr-4 py-3 bg-white border border-gray-200 rounded-xl text-gray-900 placeholder-gray-400 focus:outline-none focus:border-green-500 text-sm" />
      </div>

      {liste.length === 0 ? (
        <div className="text-center py-14 bg-white border border-gray-200 rounded-2xl text-gray-600 text-sm">Aucun compte ne correspond.</div>
      ) : (
        <div className="space-y-2">
          {visibles.map((u) => {
            const ebooks = (u.ebooksAchetes || []).map((id) => titresEbooks[id] || id);
            const formations = (u.formationsAchetees || []).map((id) => titresFormations[id] || id);
            const estOuvert = ouvert === u.id;
            const prenom = u.firstName || "";
            const message = vue === "acheteurs"
              ? `Bonjour ${prenom}, c'est l'équipe Smart Life. Merci pour votre achat ! Avez-vous bien pu accéder à votre contenu ? Nous sommes là si vous avez une question.`
              : `Bonjour ${prenom}, c'est l'équipe Smart Life. Vous avez créé votre compte sur smartlifecm.com : pouvons-nous vous aider à choisir le guide ou la formation qui vous convient ?`;
            return (
              <div key={u.id} className="bg-white border border-gray-200 rounded-2xl overflow-hidden">
                <div className="p-4 flex items-center justify-between gap-3 flex-wrap">
                  <button onClick={() => setOuvert(estOuvert ? null : u.id)} className="flex items-center gap-3 text-left min-w-0 flex-1">
                    <div className="w-10 h-10 rounded-full bg-green-100 text-green-700 flex items-center justify-center text-sm font-bold flex-shrink-0">
                      {u.firstName?.[0]?.toUpperCase()}{u.lastName?.[0]?.toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="text-gray-900 font-bold text-sm truncate">{u.firstName} {u.lastName}</p>
                      <p className="text-gray-600 text-xs truncate">{u.email}{u.phone ? ` · ${u.phone}` : ""}</p>
                    </div>
                  </button>
                  <div className="flex items-center gap-2 flex-wrap">
                    {ebooks.length > 0 && <span className="flex items-center gap-1 px-2.5 py-1 bg-amber-50 border border-amber-200 text-amber-700 rounded-full text-xs font-bold"><BookOpen size={11} />{ebooks.length} ebook{ebooks.length > 1 ? "s" : ""}</span>}
                    {formations.length > 0 && <span className="flex items-center gap-1 px-2.5 py-1 bg-green-50 border border-green-200 text-green-700 rounded-full text-xs font-bold"><Play size={11} />{formations.length} formation{formations.length > 1 ? "s" : ""}</span>}
                    {vue === "sans_achat" && <span className="text-gray-500 text-xs">{u.hasPassword ? "Mot de passe défini" : "Mot de passe non défini"}</span>}
                    {u.phone && <a href={lienWhatsApp(u.phone, message)} target="_blank" rel="noopener noreferrer" className="px-3 py-1.5 bg-[#25D366] hover:bg-[#1ebe5b] text-white rounded-lg text-xs font-bold">WhatsApp</a>}
                    {vue === "acheteurs" && (
                      <button onClick={() => setOuvert(estOuvert ? null : u.id)} className="text-gray-500 p-1" aria-label="Voir les achats">{estOuvert ? <ChevronUp size={16} /> : <ChevronDown size={16} />}</button>
                    )}
                  </div>
                </div>
                {estOuvert && vue === "acheteurs" && (
                  <div className="px-4 pb-4 border-t border-gray-100 space-y-3">
                    {ebooks.length > 0 && (
                      <div>
                        <p className="text-gray-600 text-xs font-bold mt-3 mb-2">Ebooks achetés ({ebooks.length})</p>
                        <div className="space-y-1.5">{ebooks.map((t, i) => (
                          <div key={i} className="flex items-center gap-2 p-2 bg-gray-50 rounded-lg"><BookOpen size={12} className="text-amber-600 flex-shrink-0" /><span className="text-gray-900 text-xs font-semibold truncate flex-1">{t}</span><CheckCircle size={13} className="text-green-600" /></div>
                        ))}</div>
                      </div>
                    )}
                    {formations.length > 0 && (
                      <div>
                        <p className="text-gray-600 text-xs font-bold mt-3 mb-2">Formations achetées ({formations.length})</p>
                        <div className="space-y-1.5">{formations.map((t, i) => (
                          <div key={i} className="flex items-center gap-2 p-2 bg-gray-50 rounded-lg"><Play size={12} className="text-green-600 flex-shrink-0" /><span className="text-gray-900 text-xs font-semibold truncate flex-1">{t}</span><CheckCircle size={13} className="text-green-600" /></div>
                        ))}</div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
          {liste.length > nbAffiches && (
            <button onClick={() => setNbAffiches((n) => n + PAR_PAGE)} className="w-full py-3 border border-gray-200 hover:bg-green-50 text-gray-700 rounded-xl text-sm font-bold">Voir plus ({liste.length - nbAffiches} restants)</button>
          )}
        </div>
      )}
    </div>
  );
}
