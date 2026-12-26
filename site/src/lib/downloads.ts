/**
 * The files of the application. The addresses are those of the newest release in GitHub, and the names have to be
 * those that release-desktop.yml gives (desktop/package.test.mjs checks them).
 */
const NEWEST = "https://github.com/jussikinnula/scorch/releases/latest/download/";

export const DOWNLOADS = [
  { href: `${NEWEST}SCORCH-Setup.exe`, name: "Windows", note: "An installer" },
  { href: `${NEWEST}SCORCH-Apple-silicon.dmg`, name: "Mac with Apple silicon", note: "M1 and every newer one" },
  { href: `${NEWEST}SCORCH-Intel.dmg`, name: "Mac with an Intel processor", note: "A disk image" }
];
