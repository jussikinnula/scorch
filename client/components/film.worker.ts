import { billows, filmPixels, Picture } from "./fireFilm";

export type FilmMessage = { billows: Float32Array } | { picture: Picture; pixels: Uint8ClampedArray<ArrayBuffer> };

const post = (message: FilmMessage, transfer: Transferable[] = []) => self.postMessage(message, { transfer });

self.onmessage = ({ data }: MessageEvent<Picture[]>) => {
  // The noise first: a page that needs a picture before it is made here then makes it without the noise
  post({ billows: billows() });
  for (const picture of data) {
    const pixels = filmPixels(picture);
    post({ picture, pixels }, [pixels.buffer]);
  }
};
