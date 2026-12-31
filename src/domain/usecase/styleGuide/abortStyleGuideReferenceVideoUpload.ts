import { fail, succeed } from "../../result";
import { allowed } from "../helpers";
import type { PermissionActor } from "../../entity/permissionDecision";
import type { StyleGuideRepository } from "../adapter-interface/repository/StyleGuideRepository";
import type { PermissionGrantRepository } from "../adapter-interface/repository/PermissionGrantRepository";
import type { FileStorage } from "../adapter-interface/external/FileStorage";
export const abortStyleGuideReferenceVideoUpload = async (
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
			"delete",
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
	if (s) await d.files.abortMultipartUpload(video.fileKey, s.storageUploadId);
	await d.styleGuides.deleteReferenceVideoUploadSession?.(
		i.styleGuideId,
		i.referenceVideoId,
	);
	await d.styleGuides.deleteReferenceVideo?.(
		i.styleGuideId,
		i.referenceVideoId,
	);
	return succeed(undefined);
};
