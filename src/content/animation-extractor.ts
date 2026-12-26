import type {
  AnimationMetadata,
  CssRuleSnippet,
  TransitionInfo,
  WebAnimationInfo,
} from "../shared/types/clipper";

function describeElement(el: Element | null): string {
  if (!el) return "element";
  const tag = el.tagName.toLowerCase();
  const id = el.id ? `#${el.id}` : "";
  const rawClass =
    typeof el.className === "string" ? el.className.trim() : "";
  const cls = rawClass
    ? `.${rawClass.split(/\s+/).slice(0, 2).join(".")}`
    : "";
  return `${tag}${id}${cls}`;
}

function isMeaningfulTransition(style: CSSStyleDeclaration): boolean {
  const prop = style.transitionProperty.trim().toLowerCase();
  const dur = style.transitionDuration.trim().toLowerCase();
  if (!prop || prop === "none") return false;
  if (!dur || /^0m?s(\s*,\s*0m?s)*$/.test(dur)) return false;
  return true;
}

const INTERESTING_HOVER_PROPS = [
  "transform",
  "box-shadow",
  "border-color",
  "opacity",
  "background",
  "filter",
  "scale",
];

function collectKeyframesAndHoverRules(
  keyframesOut: CssRuleSnippet[],
  hoverOut: CssRuleSnippet[],
): number {
  let corsSkippedSheets = 0;
  const seenKeyframes = new Set<string>();
  const seenHover = new Set<string>();

  const walkRules = (rules: CSSRuleList, parentSelector = "") => {
    for (let i = 0; i < rules.length; i++) {
      const rule = rules[i];

      if (rule instanceof CSSKeyframesRule) {
        if (!seenKeyframes.has(rule.name) && keyframesOut.length < 12) {
          seenKeyframes.add(rule.name);
          keyframesOut.push({
            kind: "keyframes",
            name: rule.name,
            cssText: rule.cssText.slice(0, 900),
          });
        }
        continue;
      }

      if (rule instanceof CSSStyleRule) {
        const selector = parentSelector
          ? `${parentSelector} ${rule.selectorText}`
          : rule.selectorText;

        if (/:hover/i.test(selector) && hoverOut.length < 16) {
          const cssText = rule.cssText;
          const hasInteresting = INTERESTING_HOVER_PROPS.some((prop) =>
            cssText.toLowerCase().includes(prop),
          );
          if (hasInteresting && !seenHover.has(selector)) {
            seenHover.add(selector);
            hoverOut.push({
              kind: "hover",
              name: selector.slice(0, 120),
              cssText: cssText.slice(0, 500),
            });
          }
        }

        // Support nested CSSStyleRule (modern CSS nesting: &:hover { ... })
        const maybeNested = rule as CSSStyleRule & { cssRules?: CSSRuleList };
        if (maybeNested.cssRules && maybeNested.cssRules.length > 0) {
          walkRules(maybeNested.cssRules, rule.selectorText);
        }
        continue;
      }

      const grouping = rule as CSSGroupingRule;
      if (grouping.cssRules && grouping.cssRules.length > 0) {
        walkRules(grouping.cssRules, parentSelector);
      }
    }
  };

  for (let s = 0; s < document.styleSheets.length; s++) {
    const sheet = document.styleSheets[s];
    try {
      const rules = sheet.cssRules;
      if (rules) {
        walkRules(rules);
      }
    } catch {
      corsSkippedSheets++;
    }
  }

  return corsSkippedSheets;
}

export function extractAnimationMetadata(root: Element): AnimationMetadata {
  const webAnimations: WebAnimationInfo[] = [];
  const transitions: TransitionInfo[] = [];
  const keyframes: CssRuleSnippet[] = [];
  const hoverRules: CssRuleSnippet[] = [];

  // 1. Web Animations API
  try {
    const animations = root.getAnimations?.({ subtree: true }) ?? [];
    for (const anim of animations.slice(0, 16)) {
      const effect = anim.effect as KeyframeEffect | null;
      const timing = effect?.getTiming?.();
      const target = effect?.target ?? null;
      const cssAnim = anim as Animation & { animationName?: string };

      let extractedKeyframes: Record<string, string | number | null>[] = [];
      try {
        const rawFrames = effect?.getKeyframes?.() ?? [];
        extractedKeyframes = rawFrames.slice(0, 6).map((frame) => {
          const clean: Record<string, string | number | null> = {};
          for (const [k, v] of Object.entries(frame)) {
            if (typeof v === "string" || typeof v === "number" || v === null) {
              clean[k] = v;
            }
          }
          return clean;
        });
      } catch {
        extractedKeyframes = [];
      }

      webAnimations.push({
        target: describeElement(target),
        animationName: cssAnim.animationName || anim.id || "unnamed",
        duration: timing?.duration !== undefined ? String(timing.duration) : "auto",
        easing: timing?.easing || "linear",
        iterations:
          timing?.iterations === Infinity
            ? "infinite"
            : String(timing?.iterations ?? 1),
        keyframes: extractedKeyframes,
      });
    }
  } catch {
    // Ignore unsupported getAnimations environments
  }

  // 2. Non-empty transitions via getComputedStyle
  const elements = [root, ...Array.from(root.querySelectorAll("*")).slice(0, 80)];
  const seenTransitions = new Set<string>();
  for (const el of elements) {
    if (transitions.length >= 16) break;
    const style = window.getComputedStyle(el);
    if (!isMeaningfulTransition(style)) continue;
    const desc = `${style.transitionProperty} ${style.transitionDuration} ${style.transitionTimingFunction}`.trim();
    const key = `${el.tagName}:${desc}`;
    if (seenTransitions.has(key)) continue;
    seenTransitions.add(key);
    transitions.push({
      target: describeElement(el),
      transition: desc.slice(0, 200),
    });
  }

  // 3. @keyframes & :hover rules from document.styleSheets (CORS-safe + nested rules)
  const corsSkippedSheets = collectKeyframesAndHoverRules(keyframes, hoverRules);

  return {
    webAnimations,
    transitions,
    keyframes,
    hoverRules,
    corsSkippedSheets,
  };
}
