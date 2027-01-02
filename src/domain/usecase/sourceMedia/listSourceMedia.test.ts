import { describe, expect, it, vi } from "vitest";
import { listSourceMedia } from "./listSourceMedia";
import type { PermissionActor } from "../../entity/permissionDecision";
import type { SourceMedia } from "../../entity/sourceMedia";
import type { ClipCandidateRepository } from "../adapter-interface/repository/ClipCandidateRepository";
import type { ClipCandidateCheckRepository } from "../adapter-interface/repository/ClipCandidateCheckRepository";
import type { SourceMediaRepository } from "../adapter-interface/repository/SourceMediaRepository";
import { InMemoryTenantUserOrganizationRepository } from "../testDoubles";

const actor: PermissionActor = {
	isSuperAdmin: false,
	tenantId: "tenant-a",
	tenantUserId: "user-a",
	tenantUserStatus: "active",
	grants: [
		{
			roleKind: "custom",
			permissionCode: "media",
			operations: ["view"],
			visibleScope: "tenant",
			roleOrganizationIds: [],
		},
	],
};

const media = (id: string): SourceMedia => ({
	id,
	tenantId: "tenant-a",
	name: `Recording ${id}`,
	fileKey: `tenants/tenant-a/source-media/${id}`,
	durationSeconds: 30,
	processingState: { kind: "waiting" },
	rightsConfirmedAt: "2026-01-01T00:00:00Z",
	registeredByTenantUserId: "user-a",
	registeredAt: "2026-01-01T00:00:00Z",
	retentionExpiresAt: "2026-02-01T00:00:00Z",
});

const sourceMediaRepository = (items: readonly SourceMedia[]) =>
	({
		findById: async () => null,
		findExpired: async () => [],
		save: async () => undefined,
		delete: async () => undefined,
		findAll: async () => items,
		findUploadSession: async () => null,
		saveUploadSession: async () => undefined,
		deleteUploadSession: async () => undefined,
	}) satisfies SourceMediaRepository;

describe("listSourceMedia", () => {
	it("returns each item with its proposed candidate and fix check counts from one aggregated query per count", async () => {
		const proposedCounts = vi.fn(async () => new Map([["media-a", 2]]));
		const fixCounts = vi.fn(async () => new Map([["media-a", 3]]));
		const perItemLookup = vi.fn(async () => []);
		const clipCandidates = {
			findBySourceMedia: perItemLookup,
			countProposedBySourceMedia: proposedCounts,
		} as unknown as ClipCandidateRepository;
		const checks = {
			findRunByClipCandidate: perItemLookup,
			countFixItemsBySourceMedia: fixCounts,
		} as unknown as ClipCandidateCheckRepository;

		const result = await listSourceMedia(
			{
				sourceMedia: sourceMediaRepository([
					media("media-a"),
					media("media-b"),
				]),
				grants: { findByTenantUser: async () => actor.grants },
				tenantUserOrganizations: new InMemoryTenantUserOrganizationRepository(),
				clipCandidates,
				checks,
			},
			{ actor, tenantId: "tenant-a" },
		);

		expect(result).toEqual({
			ok: true,
			value: [
				{
					...media("media-a"),
					proposedClipCandidateCount: 2,
					fixCheckCount: 3,
				},
				{
					...media("media-b"),
					proposedClipCandidateCount: 0,
					fixCheckCount: 0,
				},
			],
		});
		expect(proposedCounts).toHaveBeenCalledTimes(1);
		expect(fixCounts).toHaveBeenCalledTimes(1);
		expect(perItemLookup).not.toHaveBeenCalled();
	});

	it("returns only the actor tenant media", async () => {
		const result = await listSourceMedia(
			{
				sourceMedia: sourceMediaRepository([media("media-a")]),
				grants: { findByTenantUser: async () => actor.grants },
				tenantUserOrganizations: new InMemoryTenantUserOrganizationRepository(),
				clipCandidates: {
					countProposedBySourceMedia: async () => new Map(),
				} as unknown as ClipCandidateRepository,
				checks: {
					countFixItemsBySourceMedia: async () => new Map(),
				} as unknown as ClipCandidateCheckRepository,
			},
			{ actor, tenantId: "tenant-a" },
		);
		expect(result).toEqual({
			ok: true,
			value: [
				{
					...media("media-a"),
					proposedClipCandidateCount: 0,
					fixCheckCount: 0,
				},
			],
		});
	});
});
