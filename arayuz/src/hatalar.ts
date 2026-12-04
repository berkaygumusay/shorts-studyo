export class GecersizGirdi extends Error {
  readonly durum = 400;
  constructor(mesaj: string, readonly kod?: string) {
    super(mesaj);
    this.name = "GecersizGirdi";
  }
}

export class Bulunamadi extends Error {
  readonly durum = 404;
  constructor(mesaj: string) {
    super(mesaj);
    this.name = "Bulunamadi";
  }
}

export class Cakisma extends Error {
  readonly durum = 409;
  constructor(mesaj: string, readonly kod?: string, readonly cumleler?: string[]) {
    super(mesaj);
    this.name = "Cakisma";
  }
}

export class Reddedildi extends Error {
  readonly durum = 422;
  constructor(mesaj: string, readonly kod?: string) {
    super(mesaj);
    this.name = "Reddedildi";
  }
}

/**
 * Motor/ortam sorunu: ölçüm aracı çalışmadı, kaynaklar.json yok ya da bozuk. Ajanın hatası DEĞİLDİR: `Reddedildi`
 * olmadığı için kurgu turu yakmaz, iş `hata` olur ve sürdür yeniden dener. `durum` taşımaz (HTTP'ye ajan hatası gibi çıkmaz).
 */
export class AltyapiHatasi extends Error {
  constructor(mesaj: string) {
    super(mesaj);
    this.name = "AltyapiHatasi";
  }
}

export class DiskDolu extends Error {
  readonly durum = 507;
  constructor(mesaj: string) {
    super(mesaj);
    this.name = "DiskDolu";
  }
}

export class Kilitli extends Error {
  readonly durum = 423;
  constructor(mesaj: string) {
    super(mesaj);
    this.name = "Kilitli";
  }
}

export type Ihlal = { yol: string; tur: "degisti" | "silindi" | "eklendi" };

export class KapiIhlali extends Error {
  constructor(
    readonly ihlaller: Ihlal[],
    readonly depoDuzeyi: boolean,
    mesaj = "ajan izinli alanın dışına dokundu",
  ) {
    super(mesaj);
    this.name = "KapiIhlali";
  }
}

export class MotorHatasi extends Error {
  constructor(
    readonly komut: string,
    readonly kod: number | null,
    readonly sonSatirlar: string[],
    mesaj = `motor komutu başarısız: ${komut} (çıkış ${kod})`,
  ) {
    super(mesaj);
    this.name = "MotorHatasi";
  }
}

export class AjanCiktiHatasi extends Error {
  constructor(
    readonly asama: string,
    readonly ayrinti: string,
  ) {
    super(`ajan çıktısı geçersiz (${asama}): ${ayrinti}`);
    this.name = "AjanCiktiHatasi";
  }
}

export class AjanGirisHatasi extends Error {
  constructor() {
    super("giriş gerekli: jetonu yenile (arayuz/README.md, claude setup-token)");
    this.name = "AjanGirisHatasi";
  }
}

const SINIR_ADI = { tur: "tur", sure: "süre", butce: "bütçe" } as const;

export class AjanSinirHatasi extends Error {
  constructor(
    readonly asama: string,
    readonly tur: "tur" | "sure" | "butce",
  ) {
    super(`ajan ${SINIR_ADI[tur]} sınırını aştı (${asama})`);
    this.name = "AjanSinirHatasi";
  }
}

/** Kayıtlı oturum kimliği CLI'da yok (silindi, budandı) ya da UUID değil (eski sahte kipten kalan `sahte-*`; `GercekAjan` CLI'ya gitmeden bunu fırlatır); akış oturumsuz bir kez yeniden dener. */
export class AjanOturumYokHatasi extends Error {
  constructor() {
    super("ajan oturumu bulunamadı");
    this.name = "AjanOturumYokHatasi";
  }
}

export class AjanKactiHatasi extends Error {
  constructor() {
    super("ajan süreci sonlanmadı; sunucu kilitlendi");
    this.name = "AjanKactiHatasi";
  }
}
