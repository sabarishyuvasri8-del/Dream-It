/**
 * useThemeTransition
 * ──────────────────
 * Cinema-grade circular "Celestial Eclipse" theme transition hook.
 *
 * How it works:
 *  1. Captures the exact center coordinates of the clicked toggle button
 *     (or pointer/touch location) so the portal radiates from the icon itself.
 *  2. Uses the View Transitions API + ReactDOM.flushSync so the browser
 *     captures pixel-accurate snapshots of BOTH old and new themes.
 *  3. Suppresses CSS transition-colors during snapshot capture (`theme-vt-active`)
 *     so the new snapshot renders at 100% crisp contrast immediately.
 *  4. Drives three synchronized layers with the Web Animations API:
 *     - Expanding circular portal (`::view-transition-new(root)`)
 *     - Subtle depth recede on the outgoing theme (`::view-transition-old(root)`)
 *     - Luminous cobalt/ice-white eclipse corona riding the wavefront
 *       (`::view-transition-new(dreamit-corona)`)
 *  5. Falls back gracefully on older browsers or `prefers-reduced-motion: reduce`.
 */

import { useCallback, useRef } from "react";
import { flushSync } from "react-dom";

const TRANSITION_DURATION_MS = 780;
const TRANSITION_EASING = "cubic-bezier(0.22, 1, 0.36, 1)";

type TransitionEvent =
  | React.MouseEvent<HTMLElement>
  | React.TouchEvent<HTMLElement>
  | MouseEvent
  | TouchEvent;

function getOrigin(event?: TransitionEvent): { x: number; y: number } {
  const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;

  if (!event) {
    return { x: vw / 2, y: vh / 2 };
  }

  // Prefer the center of the toggle button itself so keyboard clicks or edge clicks
  // always radiate symmetrically from the Sun/Moon icon.
  const currentTarget = (event as React.MouseEvent<HTMLElement>).currentTarget;
  if (currentTarget && typeof currentTarget.getBoundingClientRect === "function") {
    const rect = currentTarget.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      };
    }
  }

  if ("clientX" in event && typeof event.clientX === "number" && (event.clientX !== 0 || event.clientY !== 0)) {
    return { x: event.clientX, y: event.clientY };
  }

  if ("touches" in event && event.touches?.[0]) {
    return { x: event.touches[0].clientX, y: event.touches[0].clientY };
  }

  return { x: vw / 2, y: vh / 2 };
}

function getMaxRadius(x: number, y: number): number {
  const w = window.innerWidth;
  const h = window.innerHeight;
  return Math.hypot(Math.max(x, w - x), Math.max(y, h - y));
}

function createCoronaElement(x: number, y: number, goingToLight: boolean): HTMLDivElement {
  const size = 64;
  const corona = document.createElement("div");
  corona.id = "dreamit-vt-corona";
  corona.setAttribute("aria-hidden", "true");
  corona.style.position = "fixed";
  corona.style.left = `${Math.round(x - size / 2)}px`;
  corona.style.top = `${Math.round(y - size / 2)}px`;
  corona.style.width = `${size}px`;
  corona.style.height = `${size}px`;
  corona.style.borderRadius = "9999px";
  corona.style.pointerEvents = "none";
  corona.style.zIndex = "2147483647";
  (corona.style as CSSStyleDeclaration & { viewTransitionName?: string }).viewTransitionName =
    "dreamit-corona";

  // Luminous Dream It sapphire-cobalt & icy-white eclipse ring
  corona.style.background = goingToLight
    ? "radial-gradient(circle, rgba(255,255,255,0) 58%, rgba(96,165,250,0.42) 72%, rgba(255,255,255,0.92) 81%, rgba(59,130,246,0.52) 89%, rgba(59,130,246,0) 100%)"
    : "radial-gradient(circle, rgba(0,0,0,0) 58%, rgba(37,99,235,0.48) 72%, rgba(191,219,254,0.9) 81%, rgba(59,130,246,0.58) 89%, rgba(37,99,235,0) 100%)";

  return corona;
}

function runFallbackTransition(
  x: number,
  y: number,
  onToggle: () => void,
  goingToLight: boolean
) {
  const endRadius = getMaxRadius(x, y);
  const corona = createCoronaElement(x, y, goingToLight);
  (corona.style as CSSStyleDeclaration & { viewTransitionName?: string }).viewTransitionName = "";
  corona.style.mixBlendMode = goingToLight ? "screen" : "plus-lighter";
  document.body.appendChild(corona);

  onToggle();

  const targetScale = (endRadius / 26) * 1.05;
  const anim = corona.animate(
    [
      { transform: "scale(0.35)", opacity: 0 },
      { transform: `scale(${(targetScale * 0.2).toFixed(2)})`, opacity: 0.9, offset: 0.16 },
      { transform: `scale(${(targetScale * 0.72).toFixed(2)})`, opacity: 0.55, offset: 0.65 },
      { transform: `scale(${targetScale.toFixed(2)})`, opacity: 0 },
    ],
    {
      duration: TRANSITION_DURATION_MS,
      easing: TRANSITION_EASING,
      fill: "forwards",
    }
  );

  anim.onfinish = () => corona.remove();
  anim.oncancel = () => corona.remove();
}

export function useThemeTransition() {
  const isAnimatingRef = useRef(false);

  const triggerTransition = useCallback(
    (event: TransitionEvent, onToggle: () => void) => {
      if (isAnimatingRef.current) return;

      const prefersReducedMotion =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      if (prefersReducedMotion) {
        onToggle();
        return;
      }

      const { x, y } = getOrigin(event);
      const html = document.documentElement;
      const goingToLight = html.classList.contains("dark");

      const docWithVT = document as Document & {
        startViewTransition?: (cb: () => void) => {
          ready: Promise<void>;
          finished: Promise<void>;
          skipTransition: () => void;
        };
      };

      // ── Path 1: Native View Transitions API ──────────────────────────────
      if (typeof document !== "undefined" && typeof docWithVT.startViewTransition === "function") {
        isAnimatingRef.current = true;
        const endRadius = getMaxRadius(x, y);
        let coronaEl: HTMLDivElement | null = null;

        // Disable CSS color transitions during snapshot capture so the NEW screenshot
        // renders with 100% crisp final palette colors from frame 0.
        html.classList.add("theme-vt-active");

        let transition: ReturnType<NonNullable<typeof docWithVT.startViewTransition>>;
        try {
          transition = docWithVT.startViewTransition(() => {
            flushSync(() => {
              onToggle();
            });
            coronaEl = createCoronaElement(x, y, goingToLight);
            document.body.appendChild(coronaEl);
          });
        } catch {
          html.classList.remove("theme-vt-active");
          coronaEl?.remove();
          isAnimatingRef.current = false;
          onToggle();
          return;
        }

        transition.ready
          .then(() => {
            // 1. Expanding Circular Portal revealing the new theme
            html.animate(
              {
                clipPath: [
                  `circle(0px at ${x}px ${y}px)`,
                  `circle(${endRadius}px at ${x}px ${y}px)`,
                ],
              },
              {
                duration: TRANSITION_DURATION_MS,
                easing: TRANSITION_EASING,
                fill: "both",
                pseudoElement: "::view-transition-new(root)",
              }
            );

            // 2. Subtle atmospheric dim & soften on the outgoing theme (full-bleed, zero edge seam)
            html.animate(
              [
                { filter: "brightness(1) blur(0px)" },
                { filter: "brightness(0.82) blur(2px)" },
              ],
              {
                duration: TRANSITION_DURATION_MS,
                easing: TRANSITION_EASING,
                fill: "both",
                pseudoElement: "::view-transition-old(root)",
              }
            );

            // 3. Synchronized Luminous Eclipse Corona Ring on the expanding edge
            const targetScale = (endRadius / 26) * 1.04;
            try {
              html.animate(
                [
                  { transform: "scale(0.35)", opacity: 0 },
                  { transform: `scale(${(targetScale * 0.18).toFixed(2)})`, opacity: 0.95, offset: 0.14 },
                  { transform: `scale(${(targetScale * 0.68).toFixed(2)})`, opacity: 0.65, offset: 0.62 },
                  { transform: `scale(${targetScale.toFixed(2)})`, opacity: 0 },
                ],
                {
                  duration: TRANSITION_DURATION_MS,
                  easing: TRANSITION_EASING,
                  fill: "both",
                  pseudoElement: "::view-transition-new(dreamit-corona)",
                }
              );
            } catch {
              // Ignore if pseudoElement is not captured on reduced/interrupted environments
            }
          })
          .catch(() => {
            // Fallback already cleanly finished if ready rejects
          });

        transition.finished
          .catch(() => {
            // Ignore aborted transitions
          })
          .finally(() => {
            coronaEl?.remove();
            html.classList.remove("theme-vt-active");
            isAnimatingRef.current = false;
          });

        return;
      }

      // ── Path 2: Non-View-Transition Browser Fallback ─────────────────────
      isAnimatingRef.current = true;
      runFallbackTransition(x, y, onToggle, goingToLight);
      setTimeout(() => {
        isAnimatingRef.current = false;
      }, TRANSITION_DURATION_MS + 40);
    },
    []
  );

  return triggerTransition;
}
