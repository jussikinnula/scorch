// The signing of the Windows application, with a certificate of Certum whose key is in their cloud (SimplySign).
import { execFile } from "node:child_process";
import process from "node:process";
import { promisify } from "node:util";

const run = promisify(execFile);

/**
 * The name in the certificate, which Windows shows as the publisher. An installed application accepts only an update
 * that is signed by one of these: a new name has to be here in a release BEFORE the first one that is signed with it.
 */
export const PUBLISHERS = ["Jussi Kinnula"];

/** Where ssign is, the tool that signs. Without it the application is not signed: it is given in the build of main. */
export const ssign = process.env.SSIGN;

/**
 * Signs one file in its place, called by electron-builder for the application, its uninstaller and the installer.
 *
 * ssign has signed in before this (`ssign --list-certs`) and has a session of 20 minutes. So the secret that makes
 * the codes is not given to electron-builder and the packages it uses. The code given here is wrong on purpose:
 * ssign wants one, but uses it only when there is no session, and then the signing has to fail.
 */
export async function sign({ path }) {
  await run(ssign, ["--name", "SCORCH", "--url", "https://scorch.mobile", path], {
    env: { ...process.env, CERTUM_TOKEN: "000000" }
  });
}

/** What is wrong in the signature of a file, or null when nothing is. The signature is what PowerShell tells of it. */
export function problem({ status, publisher, stamped }) {
  if (status !== "Valid") return `the signature is not valid (${status})`;
  if (!PUBLISHERS.includes(publisher)) return `the publisher is "${publisher}", not one in desktop/sign.mjs`;
  // Without the time of the signing, the signature would end with the certificate
  if (!stamped) return "the signature has no timestamp";
  return null;
}
