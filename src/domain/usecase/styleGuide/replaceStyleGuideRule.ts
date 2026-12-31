import { succeed, fail } from "../../result";
import { validateStyleRuleValue } from "../../entity/styleGuideRule";
import { allowed } from "../helpers";
import type { StyleGuideRepository } from "../adapter-interface/repository/StyleGuideRepository";
import type { PermissionGrantRepository } from "../adapter-interface/repository/PermissionGrantRepository";
import type { PermissionActor } from "../../entity/permissionDecision";
export const replaceStyleGuideRule = async (
	d: {
		styleGuides: Pick<
			StyleGuideRepository,
			"findById" | "findRule" | "saveRule"
		>;
		grants: PermissionGrantRepository;
	},
	i: {
		actor: PermissionActor;
		tenantId: string;
		styleGuideId: string;
		ruleId: string;
		status: "draft" | "confirmed";
		value: any;
	},
) => {
	if (!(await allowed(i.actor, i.tenantId, "style_guide", "edit", d.grants)))
		return fail({ reason: "forbidden" as const });
	if (!(await d.styleGuides.findById(i.tenantId, i.styleGuideId)))
		return fail({ reason: "not_found" as const });
	const old = await d.styleGuides.findRule(i.styleGuideId, i.ruleId);
	if (!old) return fail({ reason: "not_found" as const });
	const v = validateStyleRuleValue(i.value);
	if (!v.ok)
		return fail({ reason: "invalid_input" as const, detail: v.error.reason });
	const r = { ...old, status: i.status, value: v.value };
	await d.styleGuides.saveRule(r);
	return succeed(r);
};
