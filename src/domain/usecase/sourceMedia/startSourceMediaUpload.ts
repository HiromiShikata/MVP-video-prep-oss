import { succeed, fail } from "../../result";
import { allowed } from "../helpers";
import type { SourceMediaRepository } from "../adapter-interface/repository/SourceMediaRepository";
import type { PermissionGrantRepository } from "../adapter-interface/repository/PermissionGrantRepository";
import type { FileStorage } from "../adapter-interface/external/FileStorage";
import type { PermissionActor } from "../../entity/permissionDecision";
export const startSourceMediaUpload = async (
	d: {
		sourceMedia: SourceMediaRepository;
		files: FileStorage;
		grants: PermissionGrantRepository;
	},
	i: { actor: PermissionActor; tenantId: string; sourceMediaId: string },
) => {
	const m = await d.sourceMedia.findById(i.tenantId, i.sourceMediaId);
	if (!m) return fail({ reason: "not_found" as const });
	if (
		!(await allowed(
			i.actor,
			i.tenantId,
			"media",
			"register",
			d.grants,
			m.registeredByTenantUserId,
		))
	)
		return fail({ reason: "forbidden" as const });
	if (await d.sourceMedia.findUploadSession(i.tenantId, i.sourceMediaId))
		return fail({
			reason: "upload_already_started" as const,
		});
	const id = await d.files.createMultipartUpload(m.fileKey);
	await d.sourceMedia.saveUploadSession(i.tenantId, i.sourceMediaId, {
		storageUploadId: id,
		uploadedParts: [],
	});
	return succeed({ storageUploadId: id });
};
