import { extractPageContentFromDocument } from "../shared/extract-page";
import type { PageContentPayload } from "../shared/types/xray";

export function extractCurrentPageContent(): PageContentPayload {
  return extractPageContentFromDocument(document);
}
