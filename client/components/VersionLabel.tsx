import React from "react";

interface Props {
  version: string;
  /** The start of the hash of the commit, in the preview of a pull request: many builds can have the same version there. */
  commit: string;
}

/**
 * The version at the top of the pages, e.g. v0.64.3, and in a preview with its commit: v0.64.3-6583f0. The commit is a
 * part of its own, which a phone has no room for and leaves out.
 */
export default function VersionLabel({ version, commit }: Props) {
  return (
    <span className="connection__version">
      {/* One piece of text: the letters of two pieces are not set as close */}
      {`v${version}`}
      {commit && <span className="connection__commit">-{commit}</span>}
    </span>
  );
}
