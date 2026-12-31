import { useApiResource } from "../../../../api/useApiResource";
import type { ApiListResponse } from "../../../../api/apiClient";
import { isProcessingActive } from "../../../../../../src/domain/entity/processingState";
import type { SourceMedia } from "../../../../../../src/domain/entity/sourceMedia";

/**
 * `GET /api/tenants/{tenantId}/source-media`. While a media is still waiting or
 * processing (its transcription status), the list is read again every five seconds.
 */
export const useSourceMediaList = (tenantId: string) =>
	useApiResource<ApiListResponse<SourceMedia>>(
		`/api/tenants/${encodeURIComponent(tenantId)}/source-media`,
		"素材を読み込めませんでした。",
		{
			pollWhile: (list) =>
				list.items.some((media) => isProcessingActive(media.processingState)),
		},
	);
