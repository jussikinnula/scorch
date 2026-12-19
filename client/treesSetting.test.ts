import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { setTreesShown, treesShown, TREES_KEY, useTreesShown } from "./treesSetting";

describe("the setting of the trees", () => {
  it("draws them unless they are turned off, and remembers that on the device", () => {
    expect(treesShown()).toBe(true);
    const { result } = renderHook(() => useTreesShown());
    expect(result.current).toBe(true);
    act(() => setTreesShown(false));
    expect(result.current).toBe(false);
    expect(window.localStorage.getItem(TREES_KEY)).toBe("off");
    act(() => setTreesShown(true));
    expect(result.current).toBe(true);
    expect(window.localStorage.getItem(TREES_KEY)).toBeNull();
  });
});
