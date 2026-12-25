import { useSyncExternalStore } from "react";

import { followPicturesLost, picturesLost } from "../lostPictures";

/** How many times the browser has lost the pictures that are kept (client/lostPictures.ts), kept up to date. */
export const usePicturesLost = () => useSyncExternalStore(followPicturesLost, picturesLost, picturesLost);
