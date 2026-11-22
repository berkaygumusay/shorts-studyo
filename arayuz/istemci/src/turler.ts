import { useEffect, useState } from "react";
import { apiGet } from "./api";
import type { TurBilgisi } from "./tipler";

/** Kayıttaki tür anahtarının katalog adı (`/api/turler`); katalog gelmediyse ya da anahtar yoksa anahtarın kendisi. */
export function useTurAdi(anahtar: string): string {
  const [katalog, setKatalog] = useState<TurBilgisi[]>([]);
  useEffect(() => {
    let canli = true;
    void apiGet<TurBilgisi[]>("/api/turler").then((s) => {
      if (canli && s.tamam && Array.isArray(s.veri)) setKatalog(s.veri);
    });
    return () => {
      canli = false;
    };
  }, []);
  return katalog.find((t) => t.anahtar === anahtar)?.ad ?? anahtar;
}
