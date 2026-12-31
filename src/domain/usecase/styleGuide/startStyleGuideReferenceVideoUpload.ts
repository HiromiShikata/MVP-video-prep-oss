import { fail, succeed } from "../../result";
import { allowed } from "../helpers";
import type { PermissionActor } from "../../entity/permissionDecision";
import type { StyleGuideRepository } from "../adapter-interface/repository/StyleGuideRepository";
import type { PermissionGrantRepository } from "../adapter-interface/repository/PermissionGrantRepository";
import type { FileStorage } from "../adapter-interface/external/FileStorage";
export const startStyleGuideReferenceVideoUpload = async (
	d: {
		styleGuides: StyleGuideRepository;
		grants: PermissionGrantRepository;
		files: FileStorage;
	},
	i: {
		actor: PermissionActor;
		tenantId: string;
		styleGuideId: string;
		referenceVideoId: string;
	},
) => {
	const guide = await d.styleGuides.findById(i.tenantId, i.styleGuideId);
	const video = await d.styleGuides.findReferenceVideo(
		i.styleGuideId,
		i.referenceVideoId,
	);
	if (!guide || !video) return fail({ reason: "not_found" as const });
	if (
		!(await allowed(
			i.actor,
			i.tenantId,
			"media",
			"register",
			d.grants,
			guide.createdByTenantUserId ?? null,
		))
	)
		return fail({ reason: "forbidden" as const });
	if (
		!d.styleGuides.findReferenceVideoUploadSession ||
		!d.styleGuides.saveReferenceVideoUploadSession
	)
		return fail({ reason: "service_failed" as const });
	if (
		await d.styleGuides.findReferenceVideoUploadSession(
			i.styleGuideId,
			i.referenceVideoId,
		)
	)
		return fail({ reason: "upload_already_started" as const });
	const storageUploadId = await d.files.createMultipartUpload(video.fileKey);
	await d.styleGuides.saveReferenceVideoUploadSession(
		i.styleGuideId,
		i.referenceVideoId,
		{ storageUploadId, uploadedParts: [] },
	);
	return succeed({ storageUploadId });
};
