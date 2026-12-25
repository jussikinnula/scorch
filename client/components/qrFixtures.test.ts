import qrcode from "qrcode-generator";
import { expect, it } from "vitest";

/**
 * QR codes as examples in a file, for the experimental screen in Godot, which makes its own (issue 529):
 * godot/qr_test.gd compares them. Of each size from version 1 to 6, made as QrCode.tsx does.
 */
it("makes the QR codes that the screen in Godot is tested with", async () => {
  const texts = [40, 60, 80, 100].map((length) => "http://192.168.1.10:4100/#/join/abc234".padEnd(length, "x"));
  const codes = ["SCORCH", "http://10.0.0.2/#/join", ...texts].map((text) => {
    const code = qrcode(0, "M");
    code.addData(text);
    code.make();
    const across = Array.from({ length: code.getModuleCount() }, (_, i) => i);
    return { text, rows: across.map((y) => across.map((x) => Number(code.isDark(y, x))).join("")) };
  });
  expect(new Set(codes.map(({ rows }) => rows.length))).toEqual(new Set([21, 25, 29, 33, 37, 41]));
  await expect(`${JSON.stringify(codes, null, 1)}\n`).toMatchFileSnapshot("fixtures/qrcodes.json");
});
