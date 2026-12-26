import type {
  GeminiModel,
  ProviderId,
  SelectionAction,
  TranslateLang,
} from "./ai";
import type { CapturedBlockData, CmsImportPayload } from "./clipper";
import type { ExtensionSettings, PendingSidePanelAction } from "./storage";
import type { PageContentPayload } from "./xray";

export type RuntimeMessage =
  | { type: "PING" }
  | { type: "START_INSPECTOR"; captureMotion?: boolean }
  | { type: "STOP_INSPECTOR" }
  | { type: "GET_SETTINGS" }
  | { type: "SAVE_SETTINGS"; patch: Partial<ExtensionSettings> }
  | { type: "TOGGLE_DOMAIN_MENU"; domain: string; enabled: boolean }
  | {
      type: "TEST_PROVIDER_KEY";
      provider: ProviderId;
      apiKey: string;
      geminiModel?: GeminiModel;
    }
  | {
      type: "RUN_SELECTION_ACTION";
      action: Exclude<SelectionAction, "chat">;
      text: string;
      lang?: TranslateLang;
    }
  | {
      type: "TRIGGER_SELECTION_ACTION";
      action: Exclude<SelectionAction, "chat">;
      text: string;
      lang?: TranslateLang;
    }
  | { type: "OPEN_SIDE_PANEL_WITH_CONTEXT"; payload: PendingSidePanelAction }
  | { type: "EXTRACT_PAGE_CONTENT" }
  | { type: "ANALYZE_PAGE_XRAY"; page: PageContentPayload; force?: boolean }
  | { type: "GET_WINDOW_TABS" }
  | { type: "COMPARE_TABS"; tabIds: number[]; goal?: string }
  | { type: "ACTIVATE_TAB"; tabId: number }
  | { type: "CAPTURE_TAB_SCREENSHOT" }
  | { type: "GENERATE_CLIPPER_BLOCK"; captured: CapturedBlockData }
  | { type: "GENERATE_CLIPPER_PROMPT"; captured: CapturedBlockData }
  | {
      type: "EXPORT_BLOCK_TO_CMS";
      payload: CmsImportPayload;
      fallbackImageUrls?: string[];
    }
  | { type: "HIGHLIGHT_QUOTE"; quote: string }
  | { type: "BLOCK_CAPTURED"; captured: CapturedBlockData }
  | { type: "INSPECTOR_STOPPED" };

export interface StreamPortStartMessage {
  type: "CHAT_STREAM_START";
  requestId: string;
  page: PageContentPayload;
  messages: { role: "user" | "assistant"; content: string }[];
}

export interface StreamPortAbortMessage {
  type: "CHAT_STREAM_ABORT";
  requestId: string;
}

export type StreamPortClientMessage =
  | StreamPortStartMessage
  | StreamPortAbortMessage;

export type StreamPortServerMessage =
  | { type: "CHAT_STREAM_CHUNK"; requestId: string; chunk: string }
  | {
      type: "CHAT_STREAM_DONE";
      requestId: string;
      provider: ProviderId;
      model: string;
      fallbackUsed: boolean;
      fullText: string;
    }
  | { type: "CHAT_STREAM_ERROR"; requestId: string; error: string }
  | { type: "CHAT_STREAM_ABORTED"; requestId: string };
