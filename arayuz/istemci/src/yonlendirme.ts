import { useCallback, useEffect, useState } from "react";

export type Rota = { tur: "yeni"; oyun?: string } | { tur: "kesif"; kimlik: string } | { tur: "is"; ad: string };

const AD_DESENI = /^[a-z0-9][a-z0-9-]{0,63}$/;
const YENI: Rota = { tur: "yeni" };

export function rotaCoz(hash: string): Rota {
  const metin = hash.startsWith("#") ? hash.slice(1) : hash;
  const [yol = "", sorgu = ""] = metin.split("?", 2);
  const parcalar = yol.split("/");
  if (parcalar[0] !== "" || parcalar.length < 2) return YENI;
  try {
    if (parcalar[1] === "is" && parcalar.length === 3) {
      const ad = decodeURIComponent(parcalar[2] ?? "");
      return AD_DESENI.test(ad) ? { tur: "is", ad } : YENI;
    }
    if (parcalar[1] === "kesif" && parcalar.length === 3) {
      const kimlik = decodeURIComponent(parcalar[2] ?? "");
      return AD_DESENI.test(kimlik) ? { tur: "kesif", kimlik } : YENI;
    }
    if (parcalar[1] === "yeni") {
      const parca = sorgu.split("&").find((x) => x.startsWith("oyun="));
      const oyun = parca === undefined ? "" : decodeURIComponent(parca.slice(5).replace(/\+/g, " "));
      return oyun !== "" ? { tur: "yeni", oyun } : YENI;
    }
  } catch {
    /* bozuk yüzde kodlaması */
  }
  return YENI;
}

export function rotaYaz(r: Rota): string {
  if (r.tur === "is") return `#/is/${encodeURIComponent(r.ad)}`;
  if (r.tur === "kesif") return `#/kesif/${encodeURIComponent(r.kimlik)}`;
  return r.oyun !== undefined ? `#/yeni?oyun=${encodeURIComponent(r.oyun)}` : "#/yeni";
}

export function useRota(): [Rota, (r: Rota) => void] {
  const [rota, setRota] = useState<Rota>(() => rotaCoz(window.location.hash));
  useEffect(() => {
    const g = (): void => setRota(rotaCoz(window.location.hash));
    window.addEventListener("hashchange", g);
    g();
    return () => window.removeEventListener("hashchange", g);
  }, []);
  const git = useCallback((r: Rota) => {
    window.location.hash = rotaYaz(r);
  }, []);
  return [rota, git];
}
