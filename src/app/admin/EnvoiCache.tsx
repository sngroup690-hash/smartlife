"use client";
// Chargé sur toutes les pages admin : le mot de passe part dans un en-tête caché, plus dans l'adresse.
// Sur une page admin secondaire ouverte sans s'être connecté : un bandeau renvoie vers la connexion.
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { mdpAdmin } from "@/lib/admin-client";

export default function EnvoiCache() {
  const chemin = usePathname();
  const [manque, setManque] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setManque(chemin !== "/admin" && !mdpAdmin()), 0);
    return () => clearTimeout(t);
  }, [chemin]);
  if (!manque) return null;
  return (
    <div className="bg-yellow-100 border-b border-yellow-300 text-sm text-gray-900 px-4 py-2 text-center">
      Connectez-vous d&apos;abord à l&apos;administration pour voir les données de cette page :{" "}
      <a href="/admin" className="font-bold underline">se connecter</a>
    </div>
  );
}
