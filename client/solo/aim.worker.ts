import { AimRequest, chooseAim } from "./aim";

self.onmessage = ({ data }: MessageEvent<AimRequest>) => self.postMessage(chooseAim(data));
