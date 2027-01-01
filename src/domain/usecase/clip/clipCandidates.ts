import type { ClipCandidate } from "../../entity/clipCandidate";
import {
	decideClipCandidate,
	reviseClipCandidateRange,
} from "../../entity/clipCandidate";
import type { PermissionActor } from "../../entity/permissionDecision";
import type { SourceMedia } from "../../entity/sourceMedia";
import { fail, succeed, type DomainResult } from "../../result";
import type { ClipCandidateRepository } from "../adapter-interface/repository/ClipCandidateRepository";
import type { SourceMediaRepository } from "../adapter-interface/repository/SourceMediaRepository";
import type { ClipUseCaseError } from "./ClipUseCaseError";
import { permitMediaAccess } from "./permitMediaAccess";
import {
	organizationIdsOfMedia,
	type MediaOrganizationDependencies,
} from "./mediaOrganizations";

export type ClipCandidateDependencies = {
	sourceMedia: SourceMediaRepository;
	tenantUserOrganizations: MediaOrganizationDependencies["tenantUserOrganizations"];
	clipCandidates: ClipCandidateRepository;
};

export type ClipCandidateAccessInput = {
	actor: PermissionActor;
	tenantId: string;
	permissionCode: "media" | "clip_subtitle" | "export";
	operation: "view" | "edit" | "check" | "execute";
};

export const loadCandidateForAccess = async (
	deps: ClipCandidateDependencies,
	tenantId: string,
	clipCandidateId: string,
	access: Omit<ClipCandidateAccessInput, "tenantId">,
): Promise<
	DomainResult<
		{ candidate: ClipCandidate; media: SourceMedia },
		ClipUseCaseError
	>
> => {
	const candidate = await deps.clipCandidates.findById(
		tenantId,
		clipCandidateId,
	);
	if (!candidate) {
		return fail({ reason: "not_found" });
	}
	const media = await deps.sourceMedia.findById(
		tenantId,
		candidate.sourceMediaId,
	);
	if (!media) {
		return fail({ reason: "not_found" });
	}
	const allowed = permitMediaAccess({
		actor: access.actor,
		tenantId,
		permissionCode: access.permissionCode,
		operation: access.operation,
		createdByTenantUserId: media.registeredByTenantUserId,
		organizationIds: await organizationIdsOfMedia(deps, media),
	});
	return allowed
		? succeed({ candidate, media })
		: fail({ reason: "forbidden" });
};

/** The candidates of one media with the media's name and length, which the editing screen needs. */
export type ClipCandidateList = {
	sourceMedia: { id: string; name: string; durationSeconds: number };
	candidates: readonly ClipCandidate[];
};

export const listClipCandidates = async (
	deps: ClipCandidateDependencies,
	input: { actor: PermissionActor; tenantId: string; sourceMediaId: string },
): Promise<DomainResult<ClipCandidateList, ClipUseCaseError>> => {
	const media = await deps.sourceMedia.findById(
		input.tenantId,
		input.sourceMediaId,
	);
	if (!media) {
		return fail({ reason: "not_found" });
	}
	const allowed = permitMediaAccess({
		actor: input.actor,
		tenantId: input.tenantId,
		permissionCode: "media",
		operation: "view",
		createdByTenantUserId: media.registeredByTenantUserId,
		organizationIds: await organizationIdsOfMedia(deps, media),
	});
	if (!allowed) {
		return fail({ reason: "forbidden" });
	}
	const candidates = await deps.clipCandidates.findBySourceMedia(
		input.tenantId,
		media.id,
	);
	return succeed({
		sourceMedia: {
			id: media.id,
			name: media.name,
			durationSeconds: media.durationSeconds,
		},
		candidates: [...candidates].sort((a, b) => a.startSeconds - b.startSeconds),
	});
};

export const getClipCandidate = async (
	deps: ClipCandidateDependencies,
	input: { actor: PermissionActor; tenantId: string; clipCandidateId: string },
): Promise<DomainResult<ClipCandidate, ClipUseCaseError>> => {
	const loaded = await loadCandidateForAccess(
		deps,
		input.tenantId,
		input.clipCandidateId,
		{
			actor: input.actor,
			permissionCode: "media",
			operation: "view",
		},
	);
	return loaded.ok ? succeed(loaded.value.candidate) : loaded;
};

export type ClipCandidateUpdate =
	| { action: "adopt" }
	| { action: "exclude" }
	| { action: "revise"; startSeconds: number; endSeconds: number };

export const updateClipCandidate = async (
	deps: ClipCandidateDependencies,
	input: {
		actor: PermissionActor;
		tenantId: string;
		clipCandidateId: string;
		update: ClipCandidateUpdate;
	},
): Promise<DomainResult<ClipCandidate, ClipUseCaseError>> => {
	const loaded = await loadCandidateForAccess(
		deps,
		input.tenantId,
		input.clipCandidateId,
		{
			actor: input.actor,
			permissionCode: "clip_subtitle",
			operation: "edit",
		},
	);
	if (!loaded.ok) {
		return loaded;
	}
	const { candidate, media } = loaded.value;
	const next =
		input.update.action === "revise"
			? reviseClipCandidateRange(
					candidate,
					{
						startSeconds: input.update.startSeconds,
						endSeconds: input.update.endSeconds,
					},
					media.durationSeconds,
				)
			: decideClipCandidate(
					candidate,
					input.update.action === "adopt" ? "adopt" : "exclude",
				);
	if (!next.ok) {
		return fail(
			next.error.reason === "already_in_status"
				? { reason: "already_in_status" }
				: { reason: "invalid_input", detail: next.error.reason },
		);
	}
	await deps.clipCandidates.save(input.tenantId, next.value);
	return succeed(next.value);
};
