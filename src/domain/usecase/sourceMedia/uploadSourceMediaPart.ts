import { succeed, fail } from "../../result";
import { organizationIdsFor } from "../helpers";
import { allowed } from "../helpers";
import type { SourceMediaRepository } from "../adapter-interface/repository/SourceMediaRepository";
import type { PermissionGrantRepository } from "../adapter-interface/repository/PermissionGrantRepository";
import type { TenantUserOrganizationRepository } from "../adapter-interface/repository/TenantUserOrganizationRepository";
import type { FileStorage } from "../adapter-interface/external/FileStorage";
import type { PermissionActor } from "../../entity/permissionDecision";
import { uploadPartRefusal } from "../../entity/mediaUploadLimit";
export const uploadSourceMediaPart = async (
	d: {
		sourceMedia: SourceMediaRepository;
		files: FileStorage;
		grants: PermissionGrantRepository;
		tenantUserOrganizations?: TenantUserOrganizationRepository;
	},
	i: {
		actor: PermissionActor;
		tenantId: string;
		sourceMediaId: string;
		partNumber: number;
		bytes: Uint8Array;
	},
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
	const refusal = uploadPartRefusal({
		partNumber: i.partNumber,
		sizeBytes: i.bytes.length,
		otherPartsBytes: s.uploadedParts
			.filter((x) => x.partNumber !== i.partNumber)
			.reduce((sum, x) => sum + x.sizeBytes, 0),
	});
	if (refusal) return fail({ reason: refusal });
	const etag = await d.files.uploadPart(
		m.fileKey,
		s.storageUploadId,
		i.partNumber,
		i.bytes,
	);
	const parts = [
		...s.uploadedParts.filter((x) => x.partNumber !== i.partNumber),
		{ partNumber: i.partNumber, etag, sizeBytes: i.bytes.length },
	];
	await d.sourceMedia.saveUploadSession(i.tenantId, i.sourceMediaId, {
		...s,
		uploadedParts: parts,
	});
	return succeed({ partNumber: i.partNumber, etag });
};
