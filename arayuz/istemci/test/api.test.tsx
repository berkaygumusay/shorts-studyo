import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { apiGet, apiPost } from "../src/api";
import { Uygulama } from "../src/uygulama";
import { durumOrnegi, sahteFetch } from "./yardimci";

describe("api", () => {
  it("post_basliklari", async () => {
    const f = sahteFetch({ "/api/x": () => ({ durum: 200, govde: { tamam: 1 } }) });
    const s = await apiPost<{ tamam: number }>("/api/x");
    expect(s).toEqual({ tamam: true, durum: 200, veri: { tamam: 1 } });
    const c = f.cagrilar[0];
    expect(c?.yontem).toBe("POST");
    expect(c?.istek.headers.get("x-arayuz")).toBe("1");
    expect(c?.istek.headers.get("content-type")).toBe("application/json");
    expect(c?.istek.credentials).toBe("same-origin");
    expect(c?.govde).toEqual({});
  });

  it("get_veri_doner", async () => {
    sahteFetch({ "/api/y": () => ({ durum: 200, govde: [1, 2] }) });
    expect(await apiGet<number[]>("/api/y")).toEqual({ tamam: true, durum: 200, veri: [1, 2] });
  });

  it("hata_govdesi_gorunur", async () => {
    sahteFetch({ "/api/x": () => ({ durum: 409, govde: { hata: "x" } }) });
    expect(await apiPost("/api/x", { a: 1 })).toEqual({ tamam: false, durum: 409, hata: "x" });
  });

  it("json_olmayan_hata_govdesi", async () => {
    vi.stubGlobal("fetch", async () => new Response("<html>", { status: 502 }));
    expect(await apiGet("/api/x")).toEqual({ tamam: false, durum: 502, hata: "sunucu hatası (502)" });
  });

  it("ag_hatasi_firlatmaz", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("failed");
    });
    expect(await apiGet("/api/x")).toEqual({ tamam: false, durum: 0, hata: "sunucuya ulaşılamıyor" });
    expect(await apiPost("/api/x")).toEqual({ tamam: false, durum: 0, hata: "sunucuya ulaşılamıyor" });
  });

  it("oturum_403_iletisi", async () => {
    sahteFetch({ "/api/x": () => ({ durum: 403, govde: { hata: "oturum gerekli" } }) });
    expect(await apiGet("/api/x")).toEqual({
      tamam: false,
      durum: 403,
      hata: "oturum yok: terminaldeki giriş adresini aç",
    });
  });
});

describe("api 403", () => {
  it("diger_403_iletisi_gecer", async () => {
    sahteFetch({ "/api/x": () => ({ durum: 403, govde: { hata: "X-Arayuz başlığı gerekli" } }) });
    expect(await apiPost("/api/x")).toEqual({ tamam: false, durum: 403, hata: "X-Arayuz başlığı gerekli" });
  });
});

describe("uygulama", () => {
  it("uygulama_baslik", async () => {
    sahteFetch({ "/api/durum": () => ({ durum: 200, govde: durumOrnegi() }) });
    render(<Uygulama />);
    expect(await screen.findByRole("heading", { name: "Shorts Stüdyo" })).toBeTruthy();
  });
});
