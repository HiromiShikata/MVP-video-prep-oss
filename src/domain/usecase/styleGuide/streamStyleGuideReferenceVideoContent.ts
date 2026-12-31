import { fail, succeed } from "../../result";
import {
	decidePermission,
	type PermissionActor,
} from "../../entity/permissionDecision";
import type { StyleGuideRepository } from "../adapter-interface/repository/StyleGuideRepository";
import type { PermissionGrantRepository } from "../adapter-interface/repository/PermissionGrantRepository";
import type { TenantUserOrganizationRepository } from "../adapter-interface/repository/TenantUserOrganizationRepository";
import type { FileStorage } from "../adapter-interface/external/FileStorage";
import { organizationIdsFor } from "../helpers";

export const streamStyleGuideReferenceVideoContent = async (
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
		range: string | null;
	},
) => {
	const guide = await d.styleGuides.findById(i.tenantId, i.styleGuideId);
	const organizationIds = await organizationIdsFor(d.tenantUserOrganizations, [
		guide?.createdByTenantUserId ?? "",
	]);
	const video = await d.styleGuides.findReferenceVideo(
		i.styleGuideId,
		i.referenceVideoId,
	);
	if (
		!guide ||
		!video ||
		(!i.actor.isSuperAdmin && i.actor.tenantId !== i.tenantId)
	)
		return fail({ reason: "not_found" as const });
	const creator =
		(video as typeof video & { createdByTenantUserId?: string })
			.createdByTenantUserId ??
		guide.createdByTenantUserId ??
		null;
	const grants = await d.grants.findByTenantUser(
		i.actor.tenantId,
		i.actor.tenantUserId,
	);
	if (
		!decidePermission(i.actor, {
			permissionCode: "media",
			operation: "view",
			target: {
				tenantId: i.tenantId,
				organizationIds: organizationIds.get(creator ?? "") ?? [],
				createdByTenantUserId: creator,
			},
		}).allowed ||
		grants.length === 0
	)
		return fail({ reason: "forbidden" as const });
	if (!d.files.head || !d.files.openStream)
		return fail({ reason: "service_failed" as const });
	const head = await d.files.head(video.fileKey);
	if (!head) return fail({ reason: "not_found" as const });
	let start = 0,
		end = head.size - 1,
		partial = false;
	if (i.range !== null) {
		const m = /^bytes=(\d*)-(\d*)$/.exec(i.range);
		if (!m || (m[1] === "" && m[2] === "") || (m[1] === "" && m[2] === "0"))
			return fail({
				reason: "range_not_satisfiable" as const,
				size: head.size,
			});
		if (m[1] === "") {
			const suffix = Number(m[2]);
			if (!Number.isInteger(suffix) || suffix <= 0 || head.size === 0)
				return fail({
					reason: "range_not_satisfiable" as const,
					size: head.size,
				});
			start = Math.max(head.size - suffix, 0);
		} else {
			start = Number(m[1]);
			end = m[2] === "" ? head.size - 1 : Number(m[2]);
			if (
				!Number.isInteger(start) ||
				!Number.isInteger(end) ||
				start >= head.size ||
				start > end
			)
				return fail({
					reason: "range_not_satisfiable" as const,
					size: head.size,
				});
			end = Math.min(end, head.size - 1);
		}
		partial = true;
	}
	if (head.size === 0 && i.range !== null)
		return fail({ reason: "range_not_satisfiable" as const, size: 0 });
	const stream = await d.files.openStream(
		video.fileKey,
		partial ? { offset: start, length: end - start + 1 } : null,
	);
	return stream
		? succeed({
				stream,
				start,
				end,
				size: head.size,
				partial,
				contentType: video.contentType ?? "video/mp4",
			})
		: fail({ reason: "not_found" as const });
};
