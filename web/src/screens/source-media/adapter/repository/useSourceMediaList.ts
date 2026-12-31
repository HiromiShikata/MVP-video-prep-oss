import { useApiResource } from "../../../../api/useApiResource";
import type { ApiListResponse } from "../../../../api/apiClient";
import { isProcessingActive } from "../../../../../../src/domain/entity/processingState";
import type { SourceMediaListItem } from "../../domain/sourceMediaListRow";

/**
 * `GET /api/tenants/{tenantId}/source-media`. While a media is still waiting or
 * processing (its transcription status), the list is read again every five seconds.
 */
export const useSourceMediaList = (tenantId: string) =>
	useApiResource<ApiListResponse<SourceMediaListItem>>(
		`/api/tenants/${encodeURIComponent(tenantId)}/source-media`,
		"素材を読み込めませんでした。",
		{
			pollWhile: (list) =>
				list.items.some((media) => isProcessingActive(media.processingState)),
		},
	);
