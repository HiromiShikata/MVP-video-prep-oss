import { useApiResource } from "../../../../api/useApiResource";
import { browserApiClient } from "../../../../api/browserApiClient";
import type { ApiListResponse } from "../../../../api/apiClient";
import type { StyleGuide } from "../../../../../../src/domain/entity/styleGuide";

export const styleGuidesPath = (tenantId: string): string =>
	`/api/tenants/${encodeURIComponent(tenantId)}/style-guides`;

/** `GET /api/tenants/{tenantId}/style-guides` */
export const useStyleGuideList = (tenantId: string) =>
	useApiResource<ApiListResponse<StyleGuide>>(
		styleGuidesPath(tenantId),
		"制作基準を読み込めませんでした。",
	);

/** `POST /api/tenants/{tenantId}/style-guides` */
export const createStyleGuide = (
	tenantId: string,
	name: string,
): Promise<StyleGuide> =>
	browserApiClient.request<StyleGuide>({
		method: "POST",
		path: styleGuidesPath(tenantId),
		body: { name },
	});
