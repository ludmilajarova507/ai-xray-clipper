export type CmsCategory =
  | "hero"
  | "features"
  | "pricing"
  | "testimonials"
  | "cta"
  | "footer"
  | "custom";

export interface ExtractedImage {
  url: string;
  alt: string;
  source: "img" | "background";
}

export interface ComputedStyleSnapshot {
  effectiveBackground: string;
  backgroundImage: string;
  theme: "dark" | "light";
  textColor: string;
  accentColors: string[];
  palette: string[];
  fonts: string[];
  fontSizes: string[];
  borderRadius: string;
  padding: string;
  display: string;
  gridTemplateColumns?: string;
  gap?: string;
  cardStyles: string[];
  buttonStyles: string[];
}

export interface WebAnimationInfo {
  target: string;
  animationName: string;
  duration: string;
  easing: string;
  iterations: string;
  keyframes: Record<string, string | number | null>[];
}

export interface TransitionInfo {
  target: string;
  transition: string;
}

export interface CssRuleSnippet {
  kind: "keyframes" | "hover";
  name: string;
  cssText: string;
}

export interface AnimationMetadata {
  webAnimations: WebAnimationInfo[];
  transitions: TransitionInfo[];
  keyframes: CssRuleSnippet[];
  hoverRules: CssRuleSnippet[];
  corsSkippedSheets: number;
}

export interface CapturedBlockData {
  tagName: string;
  selector: string;
  width: number;
  height: number;
  sourceUrl: string;
  htmlSkeleton: string;
  images: ExtractedImage[];
  styles: ComputedStyleSnapshot;
  animations: AnimationMetadata;
  frames: string[];
  previewThumbnail?: string;
  capturedAt: string;
}

export interface GeneratedBlockResult {
  html: string;
  fields: {
    ru: Record<string, string>;
    uz: Record<string, string>;
  };
  designPrompt?: string;
  model: string;
  generatedAt: string;
}

export interface CmsImportPayload {
  name: string;
  category: CmsCategory;
  sourceUrl: string;
  previewImage?: string;
  html: string;
  designPrompt?: string;
  fields: {
    ru: Record<string, string>;
    uz: Record<string, string>;
  };
}

export interface CmsImportResponse {
  ok: boolean;
  status: number;
  blockId?: string;
  error?: string;
}
