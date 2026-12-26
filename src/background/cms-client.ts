import { getSettings } from "../shared/storage";
import type { CmsImportPayload, CmsImportResponse } from "../shared/types/clipper";
import { normalizeCmsUrl } from "../shared/utils/url";

const MAX_PREVIEW_IMAGE_LENGTH = 1900;

/**
 * Ensures previewImage complies with sitecraft-cms validation (z.string().max(2000)).
 */
export function selectCompatiblePreviewImage(
  previewImage?: string,
  fallbackImageUrls?: string[],
): string | undefined {
  if (previewImage && previewImage.trim().length <= MAX_PREVIEW_IMAGE_LENGTH) {
    return previewImage.trim();
  }

  if (Array.isArray(fallbackImageUrls)) {
    for (const url of fallbackImageUrls) {
      if (
        typeof url === "string" &&
        /^https?:\/\//i.test(url.trim()) &&
        url.trim().length <= MAX_PREVIEW_IMAGE_LENGTH
      ) {
        return url.trim();
      }
    }
  }

  return undefined;
}

export async function exportBlockToCms(
  payload: CmsImportPayload,
  fallbackImageUrls?: string[],
): Promise<CmsImportResponse> {
  const settings = await getSettings();
  const baseUrl = normalizeCmsUrl(settings.cmsUrl);
  const endpoint = `${baseUrl}/api/blocks/import`;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (settings.cmsToken.trim()) {
    headers.Authorization = `Bearer ${settings.cmsToken.trim()}`;
  }

  const previewImage = selectCompatiblePreviewImage(
    payload.previewImage,
    fallbackImageUrls,
  );

  const body: CmsImportPayload = {
    name: payload.name.trim(),
    category: payload.category,
    sourceUrl: payload.sourceUrl,
    ...(previewImage ? { previewImage } : {}),
    html: payload.html,
    ...(payload.designPrompt ? { designPrompt: payload.designPrompt } : {}),
    fields: {
      ru: payload.fields?.ru ?? {},
      uz: payload.fields?.uz ?? {},
    },
  };

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });

    let json: { block?: { id?: string }; id?: string; error?: string } | null = null;
    try {
      json = (await res.json()) as {
        block?: { id?: string };
        id?: string;
        error?: string;
      };
    } catch {
      json = null;
    }

    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        error:
          json?.error ??
          (res.status === 401
            ? "Ошибка авторизации (401). Проверьте Bearer-токен CMS во вкладке «Настройки»."
            : `CMS вернула статус HTTP ${res.status}.`),
      };
    }

    return {
      ok: true,
      status: res.status,
      blockId: json?.block?.id ?? json?.id,
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: `Не удалось подключиться к ${endpoint}. Убедитесь, что CMS запущена. (${err instanceof Error ? err.message : String(err)})`,
    };
  }
}
