import { useApiResource } from "../../../../api/useApiResource";
import type { ApiListResponse } from "../../../../api/apiClient";
import type { StyleGuide } from "../../../../../../src/domain/entity/styleGuide";
import type { StyleGuideRule } from "../../../../../../src/domain/entity/styleGuideRule";
import type { StyleGuideReferenceVideo } from "../../../../../../src/domain/entity/styleGuideReferenceVideo";

const guidePath = (tenantId: string, styleGuideId: string): string =>
	`/api/tenants/${encodeURIComponent(tenantId)}/style-guides/${encodeURIComponent(styleGuideId)}`;

/** Reads the guide, its rules and its reference videos as three resources. */
export const useStyleGuideDetail = (tenantId: string, styleGuideId: string) => {
	const base = guidePath(tenantId, styleGuideId);
	const guide = useApiResource<StyleGuide>(
		base,
		"制作基準を読み込めませんでした。",
	);
	const rules = useApiResource<ApiListResponse<StyleGuideRule>>(
		`${base}/rules`,
		"項目を読み込めませんでした。",
	);
	const referenceVideos = useApiResource<
		ApiListResponse<StyleGuideReferenceVideo>
	>(`${base}/reference-videos`, "参考動画を読み込めませんでした。");
	return {
		guide,
		rules,
		referenceVideos,
		reloadAll: () => {
			guide.reload();
			rules.reload();
			referenceVideos.reload();
		},
	};
};
