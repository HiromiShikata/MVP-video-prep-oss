import { succeed, fail } from "../../result";
import { createStyleGuideReferenceVideo } from "../../entity/styleGuideReferenceVideo";
import { allowed } from "../helpers";
import type { StyleGuideRepository } from "../adapter-interface/repository/StyleGuideRepository";
import type { PermissionGrantRepository } from "../adapter-interface/repository/PermissionGrantRepository";
import type { FileStorage } from "../adapter-interface/external/FileStorage";
import type { PermissionActor } from "../../entity/permissionDecision";
export const registerStyleGuideReferenceVideo = async (
	d: {
		styleGuides: Pick<StyleGuideRepository, "findById" | "saveReferenceVideo">;
		grants: PermissionGrantRepository;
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
	},
) => {
	if (!(await allowed(i.actor, i.tenantId, "media", "register", d.grants)))
		return fail({ reason: "forbidden" as const });
	if (!(await d.styleGuides.findById(i.tenantId, i.styleGuideId)))
		return fail({ reason: "not_found" as const });
	const v = createStyleGuideReferenceVideo({
		id: i.referenceVideoId,
		styleGuideId: i.styleGuideId,
		fileKey: `tenants/${i.tenantId}/reference-videos/${i.referenceVideoId}`,
		durationSeconds: i.durationSeconds,
		kind: "finished",
		contentType: i.contentType,
	});
	if (!v.ok)
		return fail({ reason: "invalid_input" as const, detail: v.error.reason });
	await d.styleGuides.saveReferenceVideo({
		...v.value,
		createdByTenantUserId: i.actor.tenantUserId,
	} as typeof v.value);
	return succeed({ ...v.value, createdByTenantUserId: i.actor.tenantUserId });
};
