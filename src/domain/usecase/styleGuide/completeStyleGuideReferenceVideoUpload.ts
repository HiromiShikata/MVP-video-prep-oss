import { fail, succeed } from "../../result";
import { allowed } from "../helpers";
import type { PermissionActor } from "../../entity/permissionDecision";
import type { StyleGuideRepository } from "../adapter-interface/repository/StyleGuideRepository";
import type { PermissionGrantRepository } from "../adapter-interface/repository/PermissionGrantRepository";
import type { FileStorage } from "../adapter-interface/external/FileStorage";
export const completeStyleGuideReferenceVideoUpload = async (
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
	const guide = await d.styleGuides.findById(i.tenantId, i.styleGuideId),
		video = await d.styleGuides.findReferenceVideo(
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
	const s =
		d.styleGuides.findReferenceVideoUploadSession &&
		(await d.styleGuides.findReferenceVideoUploadSession(
			i.styleGuideId,
			i.referenceVideoId,
		));
	if (!s) return fail({ reason: "upload_not_started" as const });
	if (s.uploadedParts.length === 0)
		return fail({ reason: "upload_incomplete" as const });
	await d.files.completeMultipartUpload(
		video.fileKey,
		s.storageUploadId,
		s.uploadedParts,
	);
	await d.styleGuides.deleteReferenceVideoUploadSession?.(
		i.styleGuideId,
		i.referenceVideoId,
	);
	return succeed(video);
};
