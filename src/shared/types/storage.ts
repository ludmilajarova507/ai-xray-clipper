import type {
  GeminiModel,
  ProviderMode,
  SelectionAction,
  TranslateLang,
} from "./ai";

export interface ExtensionSettings {
  theme: "light" | "dark";
  providerMode: ProviderMode;
  geminiApiKey: string;
  geminiModel: GeminiModel;
  groqApiKey: string;
  selectionMenuEnabled: boolean;
  disabledDomains: string[];
  defaultTranslateLang: TranslateLang;
  cmsUrl: string;
  cmsToken: string;
}

export const DEFAULT_SETTINGS: ExtensionSettings = {
  theme: "light",
  providerMode: "auto",
  geminiApiKey: "",
  geminiModel: "gemini-2.5-flash",
  groqApiKey: "",
  selectionMenuEnabled: true,
  disabledDomains: [],
  defaultTranslateLang: "RU",
  cmsUrl: "http://localhost:3000",
  cmsToken: "",
};

export interface PendingSidePanelAction {
  kind: "chat_fragment" | "selection_result";
  action: SelectionAction;
  text: string;
  resultText?: string;
  lang?: TranslateLang;
  provider?: string;
  sourceUrl?: string;
  createdAt: number;
}
