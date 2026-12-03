import { redirect } from "next/navigation";

// Tout se gère maintenant dans l'admin principal (/admin) :
// candidatures, demandes, ebooks, formations, acheteurs et admins.
export default function AncienneAdminAccompagnement() {
  redirect("/admin");
}
