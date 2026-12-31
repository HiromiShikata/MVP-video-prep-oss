import { browserApiClient } from "../../../../api/browserApiClient";
import type {
	StyleGuideRule,
	StyleRuleStatus,
	StyleRuleValue,
} from "../../../../../../src/domain/entity/styleGuideRule";

/**
 * Saves each item once: a replacement for an existing rule of the same item,
 * or a new rule when the item has none yet. The items are saved one after
 * another so that a failure stops at a known item.
 */
export const saveStyleGuideRules = async (
	tenantId: string,
	styleGuideId: string,
	existingRules: ReadonlyArray<StyleGuideRule>,
	values: ReadonlyArray<StyleRuleValue>,
	status: StyleRuleStatus,
): Promise<void> => {
	const base = `/api/tenants/${encodeURIComponent(tenantId)}/style-guides/${encodeURIComponent(styleGuideId)}/rules`;
	for (const value of values) {
		const existing = existingRules.find(
			(rule) => rule.value.itemCode === value.itemCode,
		);
		if (existing === undefined) {
			await browserApiClient.request({
				method: "POST",
				path: base,
				body: { status, value },
			});
		} else {
			await browserApiClient.request({
				method: "PUT",
				path: `${base}/${encodeURIComponent(existing.id)}`,
				body: { status, value },
			});
		}
	}
};
