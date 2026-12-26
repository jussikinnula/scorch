// How electron-builder makes the packages of the application. The workflow is .github/workflows/release-desktop.yml.
import { readFileSync } from "node:fs";
import process from "node:process";

import { PUBLISHERS, sign, ssign } from "./sign.mjs";

/** The version of the game, which is in package.json of the repository alone. */
const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));

/** Whether there is a certificate to sign the Mac application with: only in the build of main. */
const signed = Boolean(process.env.CSC_LINK);

export default {
  appId: "mobile.scorch.desktop",
  productName: "SCORCH",
  copyright: "Jussi Kinnula",
  extraMetadata: { version },
  directories: { output: "out" },
  files: [
    "main.mjs",
    "files.mjs",
    "updates.mjs",
    "preload.cjs",
    // The pages of text beside the game open in the browser, so they are left out
    {
      from: "../dist",
      to: "web",
      filter: [
        "**/*",
        "!{how-to-play,weapons,history,whats-new,download,privacy}/**",
        "!{ads,robots}.txt",
        "!sitemap.xml"
      ]
    }
  ],
  // With a certificate that does not work there is no package, instead of one that is not signed
  forceCodeSigning: signed,
  // Where an installed application looks for its updates
  publish: { provider: "github", owner: "jussikinnula", repo: "scorch" },
  // The application runs its own files and nothing else
  electronFuses: {
    runAsNode: false,
    enableNodeOptionsEnvironmentVariable: false,
    enableNodeCliInspectArguments: false,
    enableEmbeddedAsarIntegrityValidation: true,
    onlyLoadAppFromAsar: true,
    resetAdHocDarwinSignature: !signed
  },
  // The names have no version, so that the addresses of the newest release never change
  win: {
    target: [{ target: "nsis", arch: ["x64"] }],
    icon: "../client/public/icon-512.png",
    ...(ssign
      ? {
          forceCodeSigning: true,
          signtoolOptions: { sign, publisherName: PUBLISHERS, signingHashAlgorithms: ["sha256"] }
        }
      : {})
  },
  nsis: { oneClick: true, perMachine: false, artifactName: "SCORCH-Setup.${ext}" },
  // A package for each processor: to drop Intel, take x64 out here and its file out of the workflow. The updater tells
  // the two apart by "arm64" in the name of the zip.
  mac: {
    target: [
      { target: "dmg", arch: ["arm64", "x64"] },
      { target: "zip", arch: ["arm64", "x64"] }
    ],
    icon: "../client/public/icon-512.png",
    category: "public.app-category.games",
    artifactName: "SCORCH-${arch}.${ext}",
    hardenedRuntime: true,
    // Without a certificate it is signed as nobody, which an Apple processor needs to run it at all
    ...(signed ? {} : { identity: "-" }),
    notarize: signed
  },
  dmg: { writeUpdateInfo: false }
};
