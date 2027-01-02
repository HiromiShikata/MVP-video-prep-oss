import { useApiResource } from "../../../../api/useApiResource";
import type { ApiListResponse } from "../../../../api/apiClient";
import { isProcessingActive } from "../../../../../../src/domain/entity/processingState";
import type { SourceMediaListItem } from "../../domain/sourceMediaListRow";

export const useSourceMediaList = (tenantId: string) =>
	useApiResource<ApiListResponse<SourceMediaListItem>>(
		`/api/tenants/${encodeURIComponent(tenantId)}/source-media`,
		"素材を読み込めませんでした。",
		{
			pollWhile: (list) =>
				list.items.some((media) => isProcessingActive(media.processingState)),
		},
	);
