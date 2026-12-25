import React, { useEffect } from "react";

import { toUrl } from "../routes";
import ReferenceEntry from "./ReferenceEntry";

interface Props {
  /** The id of the weapon or the accessory. */
  id: string;
  onClose: () => void;
}

/**
 * The entry of the reference of one item, over the page where it was asked for, such as the shop: nothing of the
 * game is left or paused for it, and closing it returns to where the player was. The whole reference opens in a tab
 * of its own, for the same reason.
 */
export default function ItemInfo({ id, onClose }: Props) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="ask" onClick={onClose}>
      <div
        className="ask__plate item-info"
        role="dialog"
        aria-modal="true"
        aria-labelledby="item-info-title"
        onClick={(event) => event.stopPropagation()}
      >
        <ReferenceEntry id={id} autoPlay={false} headingId="item-info-title" />
        <div className="ask__answers item-info__foot">
          <a className="button" href={toUrl({ view: "reference", item: id })} target="_blank" rel="noopener noreferrer">
            All weapons and accessories
          </a>
          <button type="button" className="button button--primary" onClick={onClose} autoFocus>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
