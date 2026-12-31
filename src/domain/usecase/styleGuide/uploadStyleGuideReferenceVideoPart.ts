import { fail, succeed } from "../../result";
import { organizationIdsFor } from "../helpers";
import { allowed } from "../helpers";
import type { PermissionActor } from "../../entity/permissionDecision";
import type { StyleGuideRepository } from "../adapter-interface/repository/StyleGuideRepository";
import type { PermissionGrantRepository } from "../adapter-interface/repository/PermissionGrantRepository";
import type { TenantUserOrganizationRepository } from "../adapter-interface/repository/TenantUserOrganizationRepository";
import type { FileStorage } from "../adapter-interface/external/FileStorage";
import { uploadPartRefusal } from "../../entity/mediaUploadLimit";
export const uploadStyleGuideReferenceVideoPart = async (
	d: {
		styleGuides: StyleGuideRepository;
		grants: PermissionGrantRepository;
		tenantUserOrganizations?: TenantUserOrganizationRepository;
		files: FileStorage;
	},
	i: {
		actor: PermissionActor;
		tenantId: string;
		styleGuideId: string;
		referenceVideoId: string;
		partNumber: number;
		bytes: Uint8Array;
	},
) => {
	const guide = await d.styleGuides.findById(i.tenantId, i.styleGuideId),
		video = await d.styleGuides.findReferenceVideo(
			i.styleGuideId,
			i.referenceVideoId,
		);
	const organizationIds = await organizationIdsFor(d.tenantUserOrganizations, [
		guide?.createdByTenantUserId ?? "",
	]);
	if (!guide || !video) return fail({ reason: "not_found" as const });
	if (
		!(await allowed(
			i.actor,
			i.tenantId,
			"media",
			"register",
			d.grants,
			organizationIds.get(guide?.createdByTenantUserId ?? "") ?? [],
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
	const refusal = uploadPartRefusal({
		partNumber: i.partNumber,
		sizeBytes: i.bytes.length,
		otherPartsBytes: s.uploadedParts
			.filter((p) => p.partNumber !== i.partNumber)
			.reduce((sum, p) => sum + p.sizeBytes, 0),
	});
	if (refusal) return fail({ reason: refusal });
	const etag = await d.files.uploadPart(
		video.fileKey,
		s.storageUploadId,
		i.partNumber,
		i.bytes,
	);
	const parts = [
		...s.uploadedParts.filter((p) => p.partNumber !== i.partNumber),
		{ partNumber: i.partNumber, etag, sizeBytes: i.bytes.length },
	];
	await d.styleGuides.saveReferenceVideoUploadSession?.(
		i.styleGuideId,
		i.referenceVideoId,
		{ ...s, uploadedParts: parts },
	);
	return succeed({ partNumber: i.partNumber, etag });
};
