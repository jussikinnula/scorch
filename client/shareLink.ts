/**
 * Passing on the link of an online game: copying it, and sharing it through the list of the phone (#422, #370).
 * Both APIs exist only on a secure page, so a page served over plain HTTP, such as a dev server on the local
 * network, has neither, and copying falls back to the old way of the browser.
 */

/** How a copy went: "copied", or "failed" when the link has to be copied by hand. */
export type CopyResult = "copied" | "failed";

/**
 * Copies the text of a field: with the Clipboard API where there is one, otherwise, or when it refuses, by
 * selecting the field and asking the browser to copy the selection. The field is left selected either way, so
 * that a link that could not be copied is ready to be copied by hand.
 */
export async function copyField(input: HTMLInputElement): Promise<CopyResult> {
  input.focus();
  input.select();
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(input.value);
      return "copied";
    }
  } catch {
    // Refused (no permission, or the page is not in front): try the old way
  }
  input.focus();
  input.select();
  try {
    // Deprecated, but the only way to copy on a page that is not secure
    return document.execCommand("copy") ? "copied" : "failed";
  } catch {
    return "failed";
  }
}

/** Whether the browser can share a link through the list of the device. */
export function canShare(url: string) {
  if (typeof navigator.share !== "function") return false;
  try {
    return navigator.canShare?.({ url }) ?? true;
  } catch {
    return false;
  }
}

/** How a share went: "cancelled" is the list closed without sharing, which is not an error. */
export type ShareResult = "shared" | "cancelled" | "failed";

export async function shareLink(data: ShareData): Promise<ShareResult> {
  try {
    await navigator.share(data);
    return "shared";
  } catch (error) {
    return error instanceof DOMException && error.name === "AbortError" ? "cancelled" : "failed";
  }
}
