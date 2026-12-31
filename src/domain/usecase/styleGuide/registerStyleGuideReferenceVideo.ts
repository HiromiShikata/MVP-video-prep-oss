import { succeed, fail } from "../../result";
import { createStyleGuideReferenceVideo } from "../../entity/styleGuideReferenceVideo";
import { organizationIdsFor } from "../helpers";
import { allowed } from "../helpers";
import type { StyleGuideRepository } from "../adapter-interface/repository/StyleGuideRepository";
import type { PermissionGrantRepository } from "../adapter-interface/repository/PermissionGrantRepository";
import type { TenantUserOrganizationRepository } from "../adapter-interface/repository/TenantUserOrganizationRepository";
import type { FileStorage } from "../adapter-interface/external/FileStorage";
import type { PermissionActor } from "../../entity/permissionDecision";
export const registerStyleGuideReferenceVideo = async (
	d: {
		styleGuides: Pick<StyleGuideRepository, "findById" | "saveReferenceVideo">;
		grants: PermissionGrantRepository;
		tenantUserOrganizations?: TenantUserOrganizationRepository;
		files: FileStorage;
	},
	i: {
		actor: PermissionActor;
		tenantId: string;
		styleGuideId: string;
		referenceVideoId: string;
		bytes?: Uint8Array;
		durationSeconds: number;
		contentType: "video/mp4" | "video/webm" | "video/quicktime";
		fileName?: string | null;
	},
) => {
	const guide = await d.styleGuides.findById(i.tenantId, i.styleGuideId);
	if (!guide) return fail({ reason: "not_found" as const });
	const organizationIds = await organizationIdsFor(d.tenantUserOrganizations, [
		guide.createdByTenantUserId ?? "",
	]);
	if (
		!(await allowed(
			i.actor,
			i.tenantId,
			"media",
			"register",
			d.grants,
			organizationIds.get(guide.createdByTenantUserId ?? "") ?? [],
			guide.createdByTenantUserId ?? null,
		))
	)
		return fail({ reason: "forbidden" as const });
	const v = createStyleGuideReferenceVideo({
		id: i.referenceVideoId,
		styleGuideId: i.styleGuideId,
		fileKey: `tenants/${i.tenantId}/reference-videos/${i.referenceVideoId}`,
		durationSeconds: i.durationSeconds,
		kind: "finished",
		contentType: i.contentType,
		fileName: i.fileName ?? null,
	});
	if (!v.ok)
		return fail({ reason: "invalid_input" as const, detail: v.error.reason });
	await d.styleGuides.saveReferenceVideo({
		...v.value,
		createdByTenantUserId: i.actor.tenantUserId,
	} as typeof v.value);
	return succeed({ ...v.value, createdByTenantUserId: i.actor.tenantUserId });
};
