"use client";
// Mot de passe admin côté navigateur : JAMAIS écrit dans le code du site.
// Il est retenu sur cet appareil (localStorage) jusqu’à la déconnexion après la connexion à /admin,
// puis envoyé au serveur dans un en-tête caché (x-admin-password), pas dans l'adresse.
const CLE = "sl-admin-mdp";

export function mdpAdmin(): string {
  try { return localStorage.getItem(CLE) || ""; } catch { return ""; }
}

export function retenirMotDePasseAdmin(mdp: string) {
  try { localStorage.setItem(CLE, mdp); } catch { /* navigation privée */ }
}

export function oublierMotDePasseAdmin() {
  try { localStorage.removeItem(CLE); } catch { /* rien */ }
}

/** Vérifie le mot de passe auprès du serveur (jamais en comparant dans le navigateur). */
export async function verifierAdmin(mdp: string): Promise<boolean> {
  try {
    const r = await fetch("/api/admin/verifier", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: mdp }) });
    const ok = r.ok && (await r.json()).ok === true;
    if (ok) retenirMotDePasseAdmin(mdp);
    return ok;
  } catch {
    return false;
  }
}

/**
 * Les pages admin écrivent encore « ?password=… » dans leurs adresses d'appel.
 * On le retire de l'adresse avant l'envoi et on le passe dans l'en-tête caché :
 * il n'apparaît plus dans les journaux du serveur ni dans l'historique.
 */
export function installerEnvoiCache() {
  if (typeof window === "undefined") return;
  const w = window as unknown as { __slEnvoiCache?: boolean };
  if (w.__slEnvoiCache) return;
  w.__slEnvoiCache = true;
  const origine = window.fetch.bind(window);
  window.fetch = (entree: RequestInfo | URL, init?: RequestInit) => {
    try {
      const brut = typeof entree === "string" ? entree : entree instanceof URL ? entree.href : null;
      if (brut && brut.includes("password=")) {
        const u = new URL(brut, window.location.origin);
        const mdp = u.searchParams.get("password");
        if (u.origin === window.location.origin && mdp != null) {
          u.searchParams.delete("password");
          const entetes = new Headers(init?.headers);
          if (!entetes.has("x-admin-password")) entetes.set("x-admin-password", mdp);
          return origine(u.pathname + u.search, { ...init, headers: entetes });
        }
      }
    } catch { /* on envoie tel quel */ }
    return origine(entree, init);
  };
}

// Toute page qui importe ce fichier (pages admin) envoie le mot de passe en caché.
installerEnvoiCache();
