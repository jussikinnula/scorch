// Fails when a file is not signed as it should be: node check-signature.mjs <file>...
import { execFileSync } from "node:child_process";
import process from "node:process";

import { problem } from "./sign.mjs";

const files = process.argv.slice(2);
if (files.length === 0) throw new Error("No files to check");

// The name of the file is given in the environment, so that nothing in it is run
const script = `
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$signature = Get-AuthenticodeSignature -LiteralPath $env:FILE_TO_CHECK
$certificate = $signature.SignerCertificate
@{
  status = [string]$signature.Status
  publisher = if ($certificate) { $certificate.GetNameInfo('SimpleName', $false) } else { '' }
  stamped = $null -ne $signature.TimeStamperCertificate
} | ConvertTo-Json -Compress`;

for (const file of files) {
  const env = { ...process.env, FILE_TO_CHECK: file };
  // PowerShell 7 leaves a path of modules that Windows PowerShell cannot use
  for (const name of Object.keys(env)) if (name.toLowerCase() === "psmodulepath") delete env[name];
  const told = execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], { env });
  const signature = JSON.parse(told.toString("utf8"));
  const wrong = problem(signature);
  if (wrong) {
    console.error(`${file}: ${wrong}`);
    process.exitCode = 1;
  } else console.log(`${file}: signed by ${signature.publisher}`);
}
