import {
  CLOUDY_ADMIN_NAVIGATION_TABS,
  cloudyDestinations,
  cloudyNavigationMetadata,
  cloudyRouteAllowed,
  resolveCloudyDestination,
  type CloudyDestination,
} from "./cloudy-help";
import {
  cloudyDimensions,
  cloudyViewport,
  visibleBox,
  type Point,
} from "./cloudy";

export const CLOUDY_GUIDE_NAVIGATION =
  "#cloudtix-workspace-navigation, #cloudtix-admin-navigation, #public-navigation-drawer";
const CONTROL_SELECTOR =
  "[data-public-nav] a[href], #public-navigation-drawer a[href], #cloudtix-workspace-navigation a[href], #cloudtix-admin-navigation a[href], main a[href], header a[href], a[data-cloudy-nav-target]";
export type CloudyGuideControl = HTMLAnchorElement | HTMLButtonElement;
const sameHref = (left: string, right: string) => {
  try {
    const a = new URL(left, window.location.origin),
      b = new URL(right, window.location.origin);
    return (
      a.origin === window.location.origin &&
      b.origin === window.location.origin &&
      !a.search &&
      !b.search &&
      a.pathname.replace(/\/$/, "") === b.pathname.replace(/\/$/, "") &&
      a.hash === b.hash
    );
  } catch {
    return false;
  }
};
const eligible = (element: HTMLElement) =>
  !element.closest("[data-cloudy-layer]") &&
  !element.closest('[inert], [aria-disabled="true"]') &&
  element.getAttribute("aria-disabled") !== "true" &&
  !element.hasAttribute("disabled");

export function guideDestination(
  id: string,
  path: string,
): CloudyDestination | null {
  if (id === "support") return null;
  return (
    cloudyDestinations(path).find(
      (item) =>
        item.id === id &&
        /^\/(?!\/)/.test(item.href) &&
        !item.href.includes("?"),
    ) || null
  );
}

/** A caller-resolved catalog page can be reached through intermediate real controls. */
function catalogDestination(destination: CloudyDestination): boolean {
  if (!cloudyRouteAllowed(destination.href)) return false;
  const guildId = destination.href.match(
    /^\/dashboard\/guild\/(\d{15,22})(?:\/|$)/,
  )?.[1];
  const known = resolveCloudyDestination(
    destination.id,
    window.location.pathname,
    guildId
      ? { id: guildId, name: destination.title[0] || guildId }
      : undefined,
  );
  return Boolean(known && sameHref(known.href, destination.href));
}

function matchesControl(
  control: HTMLElement,
  destination: CloudyDestination,
): control is CloudyGuideControl {
  if (!control.isConnected || !eligible(control)) return false;
  if (control instanceof HTMLAnchorElement) {
    const target = control.getAttribute("target");
    return (
      control.matches(CONTROL_SELECTOR) &&
      !control.hasAttribute("download") &&
      (!target || target === "_self") &&
      sameHref(control.getAttribute("href") || "", destination.href)
    );
  }
  if (
    !(control instanceof HTMLButtonElement) ||
    control.type !== "button" ||
    control.closest("form") ||
    !control.closest("#cloudtix-admin-navigation")
  )
    return false;
  const tab = CLOUDY_ADMIN_NAVIGATION_TABS.find(
    (item) => item.id === destination.id && item.href === destination.href,
  );
  return Boolean(tab && control.getAttribute("data-admin-tab") === tab.tab);
}

/** Revalidate a pure destination control immediately before clicking it. */
export function guideAllowedControl(
  control: HTMLElement,
  destination: CloudyDestination,
): boolean {
  return (
    catalogDestination(destination) && matchesControl(control, destination)
  );
}

export function guideControl(
  destination: CloudyDestination,
): CloudyGuideControl | null {
  if (!catalogDestination(destination)) return null;
  const candidates = Array.from(
    document.querySelectorAll<HTMLElement>(
      `${CONTROL_SELECTOR}, #cloudtix-admin-navigation button[data-admin-tab]`,
    ),
  ).filter((control): control is CloudyGuideControl =>
    matchesControl(control, destination),
  );
  const navigation = candidates.filter((control) =>
    control.closest(`${CLOUDY_GUIDE_NAVIGATION}, [data-public-nav]`),
  );
  return (
    navigation.find((control) => guideVisible(control)) ||
    navigation[0] ||
    candidates.find((control) => guideVisible(control)) ||
    candidates[0] ||
    null
  );
}

export function guideVisible(element: HTMLElement): DOMRect | null {
  const box = visibleBox(element);
  if (!box || element.closest('[hidden], [aria-hidden="true"], [inert]'))
    return null;
  for (
    let parent = element.parentElement;
    parent && parent !== document.body;
    parent = parent.parentElement
  ) {
    const style = getComputedStyle(parent),
      bounds = parent.getBoundingClientRect();
    if (
      style.display === "none" ||
      style.visibility === "hidden" ||
      style.opacity === "0"
    )
      return null;
    if (
      /(hidden|clip|auto|scroll)/.test(style.overflowY) &&
      (box.top < bounds.top - 1 || box.bottom > bounds.bottom + 1)
    )
      return null;
    if (
      /(hidden|clip|auto|scroll)/.test(style.overflowX) &&
      (box.left < bounds.left - 1 || box.right > bounds.right + 1)
    )
      return null;
  }
  const view = cloudyViewport();
  return box.left >= view.left &&
    box.right <= view.right &&
    box.top >= view.top &&
    box.bottom <= view.bottom
    ? box
    : null;
}

function destinationGroup(
  destination: CloudyDestination,
): HTMLButtonElement | null {
  const tab = CLOUDY_ADMIN_NAVIGATION_TABS.find(
    (item) => item.id === destination.id && item.href === destination.href,
  );
  if (tab)
    return (
      Array.from(
        document.querySelectorAll<HTMLButtonElement>(
          "#cloudtix-admin-navigation button[data-cloudy-nav-group][data-cloudy-nav-tabs]",
        ),
      ).find(
        (button) =>
          eligible(button) &&
          cloudyNavigationMetadata(button, "data-cloudy-nav-tabs").includes(
            tab.tab,
          ),
      ) || null
    );
  return (
    Array.from(
      document.querySelectorAll<HTMLButtonElement>(
        "#public-navigation-drawer button[data-cloudy-nav-group][data-cloudy-nav-destinations], [data-public-nav] button[data-cloudy-nav-group][data-cloudy-nav-destinations]",
      ),
    ).find(
      (button) =>
        eligible(button) &&
        cloudyNavigationMetadata(button, "data-cloudy-nav-destinations").some(
          (href) => sameHref(href, destination.href),
        ),
    ) || null
  );
}

function panelToggle(panelId: string): HTMLButtonElement | null {
  return (
    Array.from(
      document.querySelectorAll<HTMLButtonElement>(
        "button[data-cloudy-nav-toggle]",
      ),
    ).find(
      (button) =>
        eligible(button) &&
        button.getAttribute("aria-expanded") !== "true" &&
        button.getAttribute("aria-controls") === panelId &&
        guideVisible(button),
    ) || null
  );
}

/** A menu entry inside closed groups. The outermost closed group opens first. */
function foldedEntry(
  destination: CloudyDestination,
): { link: HTMLAnchorElement; button: HTMLButtonElement } | null {
  const link = Array.from(
    document.querySelectorAll<HTMLAnchorElement>(
      "#cloudtix-workspace-navigation [inert] a[href]",
    ),
  ).find((entry) => sameHref(entry.getAttribute("href") || "", destination.href));
  if (!link) return null;
  let button: HTMLButtonElement | null = null;
  for (let fold = link.closest<HTMLElement>("[inert]"); fold; fold = fold.parentElement?.closest<HTMLElement>("[inert]") || null) {
    const opener = fold.id
      ? document.querySelector<HTMLButtonElement>(
          `#cloudtix-workspace-navigation button[aria-controls="${CSS.escape(fold.id)}"][aria-expanded="false"]`,
        )
      : null;
    if (opener && eligible(opener)) button = opener;
  }
  return button ? { link, button } : null;
}

/** Only known navigation disclosure controls; preserve searches and form values. */
export function guideDisclosure(
  target: HTMLElement | null,
  destination: CloudyDestination,
): HTMLButtonElement | null {
  const folded = target ? null : foldedEntry(destination);
  const knownGroup = destinationGroup(destination) || folded?.button || null;
  const panel =
    target?.closest<HTMLElement>(CLOUDY_GUIDE_NAVIGATION) ||
    knownGroup?.closest<HTMLElement>(CLOUDY_GUIDE_NAVIGATION);
  if (panel && !visibleBox(panel)) return panelToggle(panel.id);
  // This preference can remain set on phones. The desktop-only expander must
  // never be clicked there, because its mobile handler closes the sidebar.
  if (
    panel?.id === "cloudtix-workspace-navigation" &&
    panel.classList.contains("is-collapsed") &&
    matchMedia("(min-width: 1024px)").matches
  ) {
    const expander = panel.querySelector<HTMLButtonElement>(
      'button[data-cloudy-nav-expand][aria-expanded="false"]',
    );
    if (expander && eligible(expander) && guideVisible(expander))
      return expander;
  }
  if (knownGroup?.getAttribute("aria-expanded") === "false") return knownGroup;
  const group = target?.closest<HTMLElement>(".cloudtix-workspace-nav-group");
  const expander = group?.querySelector<HTMLButtonElement>(
    'button[data-cloudy-nav-group][aria-expanded="false"]',
  );
  if (expander && eligible(expander)) return expander;
  if (!target || !guideVisible(target)) {
    if (!panel) return panelToggle("public-navigation-drawer");
  }
  return null;
}

/** A short pointer position next to the requested control, clamped to the view. */
export function guidePoint(rect: DOMRect): Point {
  const view = cloudyViewport(),
    size = cloudyDimensions();
  const right = rect.right + 6;
  const left = rect.left - size.width - 6;
  return {
    x: Math.max(
      view.left + 8,
      Math.min(
        view.right - size.width - 8,
        right + size.width < view.right - 8
          ? right
          : left >= view.left + 8
            ? left
            : rect.right - size.width,
      ),
    ),
    y: Math.max(
      view.top + 8,
      Math.min(
        view.bottom - size.height - 8,
        rect.top + (rect.height - size.height) / 2,
      ),
    ),
  };
}

export function guideWait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException("Stopped", "AbortError"));
      return;
    }
    const cancel = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", cancel);
      reject(new DOMException("Stopped", "AbortError"));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", cancel);
      resolve();
    }, ms);
    signal.addEventListener("abort", cancel, { once: true });
  });
}

export function guideAtDestination(destination: CloudyDestination) {
  const wanted = new URL(destination.href, window.location.origin);
  return (
    window.location.pathname.replace(/\/$/, "") ===
      (wanted.pathname === "/dashboard" ? "/dashboard/guilds" : wanted.pathname.replace(/\/$/, "")) &&
    (!wanted.hash || window.location.hash === wanted.hash)
  );
}
