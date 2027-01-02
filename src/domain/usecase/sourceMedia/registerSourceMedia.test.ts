import { describe, expect, it } from "vitest";
import { registerSourceMedia } from "./registerSourceMedia";
import type { PermissionActor } from "../../entity/permissionDecision";
import type { SourceMediaRepository } from "../adapter-interface/repository/SourceMediaRepository";
import type { TenantRepository } from "../adapter-interface/repository/TenantRepository";
import type { PermissionGrantRepository } from "../adapter-interface/repository/PermissionGrantRepository";
import type { TenantUserOrganizationRepository } from "../adapter-interface/repository/TenantUserOrganizationRepository";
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
			operations: ["register"],
			visibleScope: "tenant",
			roleOrganizationIds: [],
		},
	],
};
const tenant = {
	id: "tenant-a",
	name: "Example Tenant",
	status: "active" as const,
	sourceMediaRetentionDays: 30,
	createdAt: "2026-01-01T00:00:00Z",
};
const deps = (
	saved: unknown[],
): {
	sourceMedia: SourceMediaRepository;
	tenants: TenantRepository;
	grants: PermissionGrantRepository;
	tenantUserOrganizations: TenantUserOrganizationRepository;
} => ({
	sourceMedia: {
		findById: async () => null,
		findExpired: async () => [],
		save: async (value: unknown) => {
			saved.push(value);
		},
		delete: async () => undefined,
		findAll: async () => [],
		findUploadSession: async () => null,
		saveUploadSession: async () => undefined,
		deleteUploadSession: async () => undefined,
	},
	tenants: {
		findById: async () => tenant,
		findAll: async () => [tenant],
		save: async () => undefined,
	},
	grants: { findByTenantUser: async () => actor.grants },
	tenantUserOrganizations: new InMemoryTenantUserOrganizationRepository(),
});
describe("registerSourceMedia", () => {
	it("registers rights-confirmed media and computes retention", async () => {
		const saved: unknown[] = [];
		const result = await registerSourceMedia(deps(saved), {
			actor,
			tenantId: "tenant-a",
			sourceMediaId: "media-a",
			name: "Example Recording",
			durationSeconds: 120,
			contentType: "video/mp4",
			rightsConfirmed: true,
			now: "2026-01-01T00:00:00Z",
		});
		expect(result.ok && result.value).toMatchObject({
			fileKey: "tenants/tenant-a/source-media/media-a",
			registeredByTenantUserId: "user-a",
			retentionExpiresAt: "2026-01-31T00:00:00.000Z",
		});
		expect(saved).toHaveLength(1);
	});
	it("propagates tenant lookup errors without storing media", async () => {
		const saved: unknown[] = [];
		const tenantLookupError = new Error("tenant lookup failed");
		const dependencies = deps(saved);
		dependencies.tenants.findById = async () => {
			throw tenantLookupError;
		};

		await expect(
			registerSourceMedia(dependencies, {
				actor,
				tenantId: "tenant-a",
				sourceMediaId: "media-a",
				name: "Example Recording",
				durationSeconds: 120,
				contentType: "video/mp4",
				rightsConfirmed: true,
				now: "2026-01-01T00:00:00Z",
			}),
		).rejects.toBe(tenantLookupError);
		expect(saved).toHaveLength(0);
	});
	it("rejects without rights and stores nothing", async () => {
		const saved: unknown[] = [];
		const result = await registerSourceMedia(deps(saved), {
			actor,
			tenantId: "tenant-a",
			sourceMediaId: "media-a",
			name: "Example Recording",
			durationSeconds: 120,
			contentType: "video/mp4",
			rightsConfirmed: false,
			now: "2026-01-01T00:00:00Z",
		});
		expect(result).toEqual({
			ok: false,
			error: { reason: "rights_not_confirmed" },
		});
		expect(saved).toHaveLength(0);
	});
	it("hides another tenant from the actor", async () => {
		const result = await registerSourceMedia(deps([]), {
			actor,
			tenantId: "tenant-b",
			sourceMediaId: "media-a",
			name: "Example Recording",
			durationSeconds: 120,
			contentType: "video/mp4",
			rightsConfirmed: true,
			now: "2026-01-01T00:00:00Z",
		});
		expect(result).toEqual({ ok: false, error: { reason: "not_found" } });
	});
});

describe("registerSourceMedia permission boundaries", () => {
	it("refuses suspended users before storing a record", async () => {
		const saved: unknown[] = [];
		const suspended = { ...actor, tenantUserStatus: "suspended" as const };
		const result = await registerSourceMedia(deps(saved), {
			actor: suspended,
			tenantId: "tenant-a",
			sourceMediaId: "media-a",
			name: "Example Recording",
			durationSeconds: 120,
			contentType: "video/mp4",
			rightsConfirmed: true,
			now: "2026-01-01T00:00:00Z",
		});
		expect(result).toEqual({ ok: false, error: { reason: "forbidden" } });
		expect(saved).toHaveLength(0);
	});
});
