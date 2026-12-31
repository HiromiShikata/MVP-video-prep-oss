import { succeed, fail } from "../../result";
import { validateStyleRuleValue } from "../../entity/styleGuideRule";
import { organizationIdsFor } from "../helpers";
import { allowed } from "../helpers";
import type { StyleGuideRepository } from "../adapter-interface/repository/StyleGuideRepository";
import type { PermissionGrantRepository } from "../adapter-interface/repository/PermissionGrantRepository";
import type { TenantUserOrganizationRepository } from "../adapter-interface/repository/TenantUserOrganizationRepository";
import type { PermissionActor } from "../../entity/permissionDecision";
import type { StyleRuleValue } from "../../entity/styleGuideRule";

const isStyleRuleValue = (value: unknown): value is StyleRuleValue => {
	if (typeof value !== "object" || value === null || !("itemCode" in value))
		return false;
	if (value.itemCode === "duration")
		return "targetSeconds" in value && typeof value.targetSeconds === "number";
	if (value.itemCode === "subtitle_position")
		return "position" in value && typeof value.position === "string";
	return (
		value.itemCode === "subtitle_chars_per_line" &&
		"maxCharsPerLine" in value &&
		typeof value.maxCharsPerLine === "number"
	);
};
export const replaceStyleGuideRule = async (
	d: {
		styleGuides: Pick<
			StyleGuideRepository,
			"findById" | "findRule" | "saveRule"
		>;
		grants: PermissionGrantRepository;
		tenantUserOrganizations?: TenantUserOrganizationRepository;
	},
	i: {
		actor: PermissionActor;
		tenantId: string;
		styleGuideId: string;
		ruleId: string;
		status: "draft" | "confirmed";
		value: unknown;
	},
) => {
	const guide = await d.styleGuides.findById(i.tenantId, i.styleGuideId);
	const organizationIds = await organizationIdsFor(d.tenantUserOrganizations, [
		guide?.createdByTenantUserId ?? "",
	]);
	if (!guide) return fail({ reason: "not_found" as const });
	if (
		!(await allowed(
			i.actor,
			i.tenantId,
			"style_guide",
			"edit",
			d.grants,
			organizationIds.get(guide?.createdByTenantUserId ?? "") ?? [],
			guide.createdByTenantUserId ?? null,
		))
	)
		return fail({ reason: "forbidden" as const });
	const old = await d.styleGuides.findRule(i.styleGuideId, i.ruleId);
	if (!old) return fail({ reason: "not_found" as const });
	if (!isStyleRuleValue(i.value))
		return fail({ reason: "invalid_input" as const, detail: "rule_value" });
	const v = validateStyleRuleValue(i.value);
	if (!v.ok)
		return fail({ reason: "invalid_input" as const, detail: v.error.reason });
	const r = { ...old, status: i.status, value: v.value };
	await d.styleGuides.saveRule(r);
	if ("save" in d.styleGuides && typeof d.styleGuides.save === "function")
		await d.styleGuides.save({ ...guide, updatedAt: new Date().toISOString() });
	return succeed(r);
};
