import { succeed, fail } from "../../result";
import { allowed } from "../helpers";
import type { SourceMediaRepository } from "../adapter-interface/repository/SourceMediaRepository";
import type { PermissionGrantRepository } from "../adapter-interface/repository/PermissionGrantRepository";
import type { FileStorage } from "../adapter-interface/external/FileStorage";
import type { PermissionActor } from "../../entity/permissionDecision";
export const abortSourceMediaUpload = async (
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
			"delete",
			d.grants,
			m.registeredByTenantUserId,
		))
	)
		return fail({ reason: "forbidden" as const });
	const s = await d.sourceMedia.findUploadSession(i.tenantId, i.sourceMediaId);
	if (s) await d.files.abortMultipartUpload(m.fileKey, s.storageUploadId);
	await d.sourceMedia.deleteUploadSession(i.tenantId, i.sourceMediaId);
	await d.sourceMedia.delete(i.sourceMediaId);
	return succeed(undefined);
};
