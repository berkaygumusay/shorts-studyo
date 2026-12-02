import { setImmediate } from "node:timers/promises";
import { expect, it } from "vitest";
import { sesZarfi } from "../src/ses-zarfi.js";

it("büyük PCM zarfı hesaplanırken olay döngüsüne döner", async () => {
  const wav = Buffer.alloc(44 + 512 * 1024);
  wav.write("RIFF");
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(48000, 24);
  wav.writeUInt32LE(96000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(wav.length - 44, 40);
  wav.writeInt16LE(-32768, wav.length - 2);
  let bitti = false;
  const hesap = sesZarfi(wav).then((zarf) => {
    bitti = true;
    return zarf;
  });
  await setImmediate();
  expect(bitti).toBe(false);
  expect((await hesap)?.tepe_degerleri.at(-1)).toBe(1);
});
