import { useApiResource } from "../../../../api/useApiResource";
import type { ApiListResponse } from "../../../../api/apiClient";
import type { SourceMedia } from "../../../../../../src/domain/entity/sourceMedia";

/** `GET /api/tenants/{tenantId}/source-media` */
export const useSourceMediaList = (tenantId: string) =>
	useApiResource<ApiListResponse<SourceMedia>>(
		`/api/tenants/${encodeURIComponent(tenantId)}/source-media`,
		"素材を読み込めませんでした。",
	);
