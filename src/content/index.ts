import type { SelectionAction, TranslateLang } from "../shared/types/ai";
import { BlockInspectorOverlay } from "./block-inspector";
import { extractCurrentPageContent } from "./extractor";
import { highlightQuoteOnPage } from "./highlighter";
import { SelectionMenuOverlay } from "./selection-menu";

declare global {
  interface Window {
    __AI_XRAY_CONTENT_INIT__?: boolean;
  }
}

interface ContentMessage {
  type?: string;
  action?: Exclude<SelectionAction, "chat">;
  text?: string;
  lang?: TranslateLang;
  quote?: string;
  captureMotion?: boolean;
}

if (!window.__AI_XRAY_CONTENT_INIT__) {
  window.__AI_XRAY_CONTENT_INIT__ = true;

  const selectionMenu = new SelectionMenuOverlay();
  const inspector = new BlockInspectorOverlay();

  selectionMenu.mount();

  chrome.runtime.onMessage.addListener(
    (message: ContentMessage, _sender, sendResponse) => {
      if (!message || typeof message !== "object") return;

      if (message.type === "PING") {
        sendResponse({ ok: true, url: window.location.href });
        return;
      }

      if (message.type === "EXTRACT_PAGE_CONTENT") {
        try {
          const page = extractCurrentPageContent();
          sendResponse({ ok: true, page });
        } catch (err) {
          sendResponse({
            ok: false,
            error: err instanceof Error ? err.message : String(err),
          });
        }
        return;
      }

      if (message.type === "HIGHLIGHT_QUOTE" && message.quote) {
        const res = highlightQuoteOnPage(message.quote);
        sendResponse(res);
        return;
      }

      if (
        message.type === "TRIGGER_SELECTION_ACTION" &&
        message.action &&
        message.text
      ) {
        selectionMenu.triggerFromContextMenu(
          message.action,
          message.text,
          message.lang,
        );
        sendResponse({ ok: true });
        return;
      }

      if (message.type === "START_INSPECTOR") {
        inspector.start({ captureMotion: Boolean(message.captureMotion) });
        sendResponse({ ok: true });
        return;
      }

      if (message.type === "STOP_INSPECTOR") {
        inspector.stop();
        sendResponse({ ok: true });
      }
    },
  );
}
