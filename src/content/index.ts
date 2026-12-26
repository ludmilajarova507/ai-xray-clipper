import { BlockInspectorOverlay } from "./block-inspector";
import { SelectionMenuOverlay } from "./selection-menu";

declare global {
  interface Window {
    __AI_XRAY_CONTENT_INIT__?: boolean;
  }
}

interface ContentMessage {
  type?: string;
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

      if (message.type === "START_INSPECTOR") {
        inspector.start();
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
