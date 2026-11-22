export class GecersizGirdi extends Error {
  readonly durum = 400;
  constructor(mesaj: string) {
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
  constructor(mesaj: string) {
    super(mesaj);
    this.name = "Cakisma";
  }
}

export class Reddedildi extends Error {
  readonly durum = 422;
  constructor(mesaj: string) {
    super(mesaj);
    this.name = "Reddedildi";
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
