/**
 * What the page of the weapons on the site does with its screen (issue 562, site/src/components/Arsenal.astro). The
 * page is whole without it: this shows the screen, chooses its item and loads what draws it, which is a good part of
 * the game, only when the screen is seen.
 *
 * In a wide window the screen is beside the list and shows the item that is level with it. In a narrow one there is no
 * room for it beside the text, and over the text it would cover it: there each item has a button that opens the screen
 * in its place in the text.
 */
import type { openScreen, ScreenMode } from "./ItemScreen";
import { levelWith, slideOf } from "./place";

/** The window in which the screen is beside the list: the same as in site/src/styles/site.css. */
export const BESIDE = "(min-width: 62rem) and (scripting: enabled)";
/** How long an item has to stay level with the screen before its scene starts: those scrolled past do not start. */
export const SETTLE = 180;
/** How much of the screen has to be in sight for it to play. */
const SEEN = 0.2;
/** The room between the bar of the groups and the screen. */
const UNDER = 24;

export function startScreen(list: HTMLElement, load: () => Promise<{ openScreen: typeof openScreen }>) {
  const place = list.querySelector<HTMLElement>(".screen-place")!;
  const screen = list.querySelector<HTMLElement>(".screen")!;
  const field = screen.querySelector<HTMLElement>(".screen__field")!;
  const name = screen.querySelector<HTMLElement>(".screen__name")!;
  const tells = screen.querySelector<HTMLElement>(".screen__tells")!;
  const stop = screen.querySelector<HTMLButtonElement>(".screen__stop")!;
  const bar = document.querySelector<HTMLElement>(".groups");
  const items = [...list.querySelectorAll<HTMLElement>(".item")];
  const buttons = new Map<string, HTMLButtonElement>();

  const beside = matchMedia(BESIDE);
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const saves = !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;

  let shown: string | null = null;
  /** What was shown last, which stays on the screen that is put away. */
  let last = "";
  /** Whether the user, or the device, wants no motion. */
  let stopped = still.matches || saves;
  /** With data saved, nothing is loaded before it is asked for. */
  let asked = !saves;
  let seen = false;
  let show: ReturnType<typeof openScreen> | null = null;
  let loading = false;
  let settle: ReturnType<typeof setTimeout> | undefined;

  const mode = (): ScreenMode => (shown === null || !seen || document.hidden ? "off" : stopped ? "still" : "moving");

  function update() {
    stop.textContent = stopped ? "Play" : "Stop";
    last = shown ?? last;
    if (show) show(last, mode());
    else if (!loading && asked && mode() !== "off") {
      loading = true;
      load().then(
        (loaded) => {
          show = loaded.openScreen(field);
          update();
        },
        // Without a connection, for example: the page is as it is without scripts
        () => {
          list.classList.add("arsenal--plain");
          screen.hidden = true;
          buttons.forEach((button) => button.remove());
          removeEventListener("scroll", follow);
        }
      );
    }
  }

  function choose(id: string | null) {
    if (id === shown) return;
    shown = id;
    const item = items.find((each) => each.id === id);
    if (item) {
      name.textContent = item.querySelector("h3")!.textContent;
      tells.textContent = item.dataset.scene ?? "";
    }
    update();
  }

  /** Beside the list: puts the screen in its place, and shows what is level with it once that has settled. */
  function follow() {
    if (!beside.matches || screen.hidden) return;
    const under = (bar?.getBoundingClientRect().height ?? 0) + (parseFloat(bar ? getComputedStyle(bar).top : "0") || 0);
    const usual = under + UNDER;
    const page = document.documentElement;
    const box = screen.getBoundingClientRect();
    const [fieldBox, end] = [field.getBoundingClientRect(), place.getBoundingClientRect().bottom];
    const half = fieldBox.top - box.top + fieldBox.height / 2;
    const slide = slideOf(usual + half, end - box.height + half, page.scrollHeight - innerHeight - scrollY);
    screen.style.top = `${usual + slide}px`;
    const { top, height } = field.getBoundingClientRect();
    const level = levelWith(
      items.map((item) => {
        const { top, bottom } = item.getBoundingClientRect();
        return { id: item.id, top, bottom };
      }),
      top + height / 2
    );
    clearTimeout(settle);
    if (level !== shown) settle = setTimeout(() => choose(level), shown === null ? 0 : SETTLE);
  }

  /** In a narrow window: opens the screen in an item, or closes it where it is open. */
  function toggle(item: HTMLElement) {
    const button = buttons.get(item.id)!;
    const before = button.getBoundingClientRect().top;
    const open = shown !== item.id || screen.hidden;
    if (open) {
      button.after(screen);
      screen.hidden = false;
      // It was asked for by hand, also from a device that wants less motion
      [stopped, asked] = [false, true];
      choose(item.id);
    } else {
      screen.hidden = true;
      choose(null);
    }
    tellButtons();
    update();
    // The screen may have gone from an item above: the one that was pressed stays where it was
    scrollBy({ top: button.getBoundingClientRect().top - before, behavior: "instant" });
  }

  function tellButtons() {
    for (const [id, button] of buttons) {
      const item = button.parentElement!.querySelector("h3")!.textContent;
      const open = id === shown && !screen.hidden;
      button.setAttribute("aria-expanded", String(open));
      button.textContent = open ? "Close the scene" : "Watch it";
      button.setAttribute("aria-label", `${button.textContent}: ${item}`);
    }
  }

  function arrange() {
    clearTimeout(settle);
    if (beside.matches) {
      place.append(screen);
      screen.hidden = false;
      follow();
    } else {
      place.append(screen);
      screen.hidden = true;
      screen.style.top = "";
      choose(null);
    }
    tellButtons();
    update();
  }

  for (const item of items) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "button button--steel button--small item__watch";
    button.addEventListener("click", () => toggle(item));
    item.querySelector(".item__summary")!.after(button);
    buttons.set(item.id, button);
  }

  stop.addEventListener("click", () => {
    stopped = !stopped;
    asked = true;
    update();
  });
  still.addEventListener("change", () => {
    stopped = still.matches;
    update();
  });
  beside.addEventListener("change", arrange);
  document.addEventListener("visibilitychange", update);
  new IntersectionObserver(
    (entries) => {
      seen = entries.at(-1)!.intersectionRatio >= SEEN;
      update();
    },
    { threshold: [0, SEEN] }
  ).observe(field);
  addEventListener("scroll", follow, { passive: true });
  addEventListener("resize", follow);
  arrange();
}
