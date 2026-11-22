export type ApiSonuc<T> = { tamam: true; durum: number; veri: T } | { tamam: false; durum: number; hata: string };

const OTURUM_YOK = "oturum yok: terminaldeki giriş adresini aç";

async function istek<T>(yol: string, init: RequestInit): Promise<ApiSonuc<T>> {
  let yanit: Response;
  try {
    yanit = await fetch(yol, { ...init, credentials: "same-origin" });
  } catch {
    return { tamam: false, durum: 0, hata: "sunucuya ulaşılamıyor" };
  }
  let govde: unknown;
  let jsonMu = true;
  try {
    govde = await yanit.json();
  } catch {
    jsonMu = false;
  }
  if (yanit.ok && jsonMu) return { tamam: true, durum: yanit.status, veri: govde as T };
  const sunucuHatasi =
    jsonMu && typeof govde === "object" && govde !== null && typeof (govde as { hata?: unknown }).hata === "string"
      ? (govde as { hata: string }).hata
      : null;
  if (yanit.status === 403 && sunucuHatasi === "oturum gerekli") return { tamam: false, durum: 403, hata: OTURUM_YOK };
  return { tamam: false, durum: yanit.status, hata: sunucuHatasi ?? `sunucu hatası (${yanit.status})` };
}

export function apiGet<T>(yol: string, sinyal?: AbortSignal): Promise<ApiSonuc<T>> {
  return istek<T>(yol, sinyal === undefined ? { method: "GET" } : { method: "GET", signal: sinyal });
}

export function apiPost<T>(yol: string, govde?: unknown): Promise<ApiSonuc<T>> {
  return istek<T>(yol, {
    method: "POST",
    headers: { "X-Arayuz": "1", "Content-Type": "application/json" },
    body: JSON.stringify(govde ?? {}),
  });
}
