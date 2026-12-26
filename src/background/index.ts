import { isRestrictedUrl } from "../shared/utils/url";

chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel
    ?.setPanelBehavior?.({ openPanelOnActionClick: true })
    .catch(() => undefined);
});

chrome.action.onClicked.addListener((tab) => {
  if (tab.windowId !== undefined && chrome.sidePanel?.open) {
    chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => undefined);
  }
});

interface RuntimeRequest {
  type?: string;
}

chrome.runtime.onMessage.addListener(
  (message: RuntimeRequest, _sender, sendResponse) => {
    if (!message || typeof message !== "object") return;

    if (message.type === "PING") {
      sendResponse({ ok: true, serviceWorker: true });
      return;
    }

    if (
      message.type === "START_INSPECTOR" ||
      message.type === "STOP_INSPECTOR"
    ) {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        const activeTab = tabs[0];
        if (!activeTab?.id || isRestrictedUrl(activeTab.url)) {
          sendResponse({ ok: false, error: "Restricted page" });
          return;
        }
        chrome.tabs.sendMessage(
          activeTab.id,
          { type: message.type },
          () => {
            const err = chrome.runtime.lastError;
            sendResponse({ ok: !err, error: err?.message });
          },
        );
      });
      return true;
    }
  },
);
