import { succeed, fail } from "../../result";
import { organizationIdsFor } from "../helpers";
import { allowed } from "../helpers";
import type { SourceMediaRepository } from "../adapter-interface/repository/SourceMediaRepository";
import type { PermissionGrantRepository } from "../adapter-interface/repository/PermissionGrantRepository";
import type { TenantUserOrganizationRepository } from "../adapter-interface/repository/TenantUserOrganizationRepository";
import type { FileStorage } from "../adapter-interface/external/FileStorage";
import type { PermissionActor } from "../../entity/permissionDecision";
export const completeSourceMediaUpload = async (
	d: {
		sourceMedia: SourceMediaRepository;
		files: FileStorage;
		grants: PermissionGrantRepository;
		tenantUserOrganizations?: TenantUserOrganizationRepository;
	},
	i: { actor: PermissionActor; tenantId: string; sourceMediaId: string },
) => {
	const m = await d.sourceMedia.findById(i.tenantId, i.sourceMediaId),
		s = await d.sourceMedia.findUploadSession(i.tenantId, i.sourceMediaId);
	const organizationIds = await organizationIdsFor(d.tenantUserOrganizations, [
		m?.registeredByTenantUserId ?? "",
	]);
	if (!m) return fail({ reason: "not_found" as const });
	if (
		!(await allowed(
			i.actor,
			i.tenantId,
			"media",
			"register",
			d.grants,
			organizationIds.get(m?.registeredByTenantUserId ?? "") ?? [],
			m.registeredByTenantUserId,
		))
	)
		return fail({ reason: "forbidden" as const });
	if (!s) return fail({ reason: "upload_not_started" as const });
	if (s.uploadedParts.length === 0)
		return fail({ reason: "upload_incomplete" as const });
	await d.files.completeMultipartUpload(
		m.fileKey,
		s.storageUploadId,
		s.uploadedParts,
	);
	await d.sourceMedia.deleteUploadSession(i.tenantId, i.sourceMediaId);
	return succeed(m);
};
