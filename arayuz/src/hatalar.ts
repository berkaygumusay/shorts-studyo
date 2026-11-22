export class GecersizGirdi extends Error {
  readonly durum = 400;
  constructor(mesaj: string) {
    super(mesaj);
    this.name = "GecersizGirdi";
  }
}
