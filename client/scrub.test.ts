import { describe, expect, it } from "vitest";

import { scrubUrl } from "./scrub";

describe("scrubUrl", () => {
  it("takes the codes of rooms and the tokens of invitations out of the routes", () => {
    expect(scrubUrl("https://scorch.mobile/#/join/AbC123xyz")).toBe("https://scorch.mobile/#/join/:code");
    expect(scrubUrl("https://scorch.mobile/#/play/7sr7nehy")).toBe("https://scorch.mobile/#/play/:code");
    expect(scrubUrl("https://scorch.mobile/#/screen/2bb79kfk?x=1")).toBe("https://scorch.mobile/#/screen/:code?x=1");
    expect(scrubUrl("/#/controller/7sr7nehy")).toBe("/#/controller/:code");
  });

  it("leaves the other routes as they are", () => {
    expect(scrubUrl("https://scorch.mobile/#/solo")).toBe("https://scorch.mobile/#/solo");
    expect(scrubUrl("https://scorch.mobile/#/online/new")).toBe("https://scorch.mobile/#/online/new");
    expect(scrubUrl("https://scorch.mobile/")).toBe("https://scorch.mobile/");
  });
});
