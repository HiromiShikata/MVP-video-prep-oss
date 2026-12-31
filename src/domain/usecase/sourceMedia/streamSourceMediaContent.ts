import { fail, succeed } from "../../result";
import {
	decidePermission,
	type PermissionActor,
} from "../../entity/permissionDecision";
import type { SourceMediaRepository } from "../adapter-interface/repository/SourceMediaRepository";
import type { PermissionGrantRepository } from "../adapter-interface/repository/PermissionGrantRepository";
import type { FileStorage } from "../adapter-interface/external/FileStorage";
import type { MediaOrganizationDependencies } from "../clip/mediaOrganizations";
import { organizationIdsOfMedia } from "../clip/mediaOrganizations";

export const streamSourceMediaContent = async (
	d: MediaOrganizationDependencies & {
		sourceMedia: SourceMediaRepository;
		grants: PermissionGrantRepository;
		files: FileStorage;
	},
	i: {
		actor: PermissionActor;
		tenantId: string;
		id: string;
		range: string | null;
	},
) => {
	const media = await d.sourceMedia.findById(i.tenantId, i.id);
	if (!media || (!i.actor.isSuperAdmin && i.actor.tenantId !== i.tenantId))
		return fail({ reason: "not_found" as const });
	const grants = await d.grants.findByTenantUser(
		i.actor.tenantId,
		i.actor.tenantUserId,
	);
	const organizationIds = await organizationIdsOfMedia(d, media);
	if (
		!decidePermission(i.actor, {
			permissionCode: "media",
			operation: "view",
			target: {
				tenantId: i.tenantId,
				organizationIds,
				createdByTenantUserId: media.registeredByTenantUserId,
			},
		}).allowed ||
		grants.length === 0
	)
		return fail({ reason: "forbidden" as const });
	if (!d.files.head || !d.files.openStream)
		return fail({ reason: "service_failed" as const });
	const head = await d.files.head(media.fileKey);
	if (!head) return fail({ reason: "not_found" as const });
	const size = head.size;
	let start = 0;
	let end = size - 1;
	let partial = false;
	if (i.range !== null) {
		const match = /^bytes=(\d*)-(\d*)$/.exec(i.range);
		if (
			!match ||
			(match[1] === "" && match[2] === "") ||
			(match[1] === "" && match[2] === "0")
		)
			return fail({ reason: "range_not_satisfiable" as const, size });
		if (match[1] === "") {
			const suffix = Number(match[2]);
			if (!Number.isInteger(suffix) || suffix <= 0 || size === 0)
				return fail({ reason: "range_not_satisfiable" as const, size });
			start = Math.max(size - suffix, 0);
		} else {
			start = Number(match[1]);
			end = match[2] === "" ? size - 1 : Number(match[2]);
			if (
				!Number.isInteger(start) ||
				!Number.isInteger(end) ||
				start >= size ||
				start > end
			)
				return fail({ reason: "range_not_satisfiable" as const, size });
			end = Math.min(end, size - 1);
		}
		partial = true;
	}
	if (size === 0 && i.range !== null)
		return fail({ reason: "range_not_satisfiable" as const, size });
	const stream = await d.files.openStream(
		media.fileKey,
		partial ? { offset: start, length: end - start + 1 } : null,
	);
	return stream
		? succeed({
				stream,
				start,
				end,
				size,
				partial,
				contentType: media.contentType ?? "video/mp4",
			})
		: fail({ reason: "not_found" as const });
};
