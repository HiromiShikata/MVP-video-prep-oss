import { describe, expect, it } from "vitest";
import type { PermissionActor } from "../../entity/permissionDecision";
import type { SourceMediaRepository } from "../adapter-interface/repository/SourceMediaRepository";
import type { FileStorage } from "../adapter-interface/external/FileStorage";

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
const media = {
	id: "media-a",
	tenantId: "tenant-a",
	name: "Example Recording",
	fileKey: "tenants/tenant-a/source-media/media-a",
	durationSeconds: 30,
	processingState: { kind: "waiting" as const },
	rightsConfirmedAt: "2026-01-01T00:00:00Z",
	registeredByTenantUserId: "user-a",
	registeredAt: "2026-01-01T00:00:00Z",
	retentionExpiresAt: "2026-02-01T00:00:00Z",
};
const streamSourceMediaContentModule = "./streamSourceMediaContent";
type StreamSourceMediaContent = (
	deps: {
		sourceMedia: SourceMediaRepository;
		grants: {
			findByTenantUser: () => Promise<PermissionActor["grants"]>;
		};
		files: FileStorage;
		tenantUserOrganizations?: {
			findByTenantUserIds: (tenantUserIds: readonly string[]) => Promise<
				readonly {
					id: string;
					tenantId: string;
					tenantUserId: string;
					organizationId: string;
				}[]
			>;
		};
	},
	input: {
		actor: PermissionActor;
		tenantId: string;
		id: string;
		range: string | null;
	},
) => Promise<
	| {
			ok: true;
			value: {
				stream: ReadableStream<Uint8Array>;
				start: number;
				end: number;
				size: number;
				partial: boolean;
			};
	  }
	| { ok: false; error: { reason: string; size?: number } }
>;
const repository = (
	value: typeof media | null = media,
): SourceMediaRepository => ({
	findById: async () => value,
	findExpired: async () => [],
	save: async () => undefined,
	delete: async () => undefined,
	findAll: async () => [],
	findUploadSession: async () => null,
	saveUploadSession: async () => undefined,
	deleteUploadSession: async () => undefined,
});
const storage = (
	bytes = new Uint8Array([0, 1, 2, 3, 4, 5, 6]),
): FileStorage & {
	head: (fileKey: string) => Promise<{ size: number } | null>;
	openStream: (
		fileKey: string,
		range: { offset: number; length: number } | null,
	) => Promise<ReadableStream<Uint8Array> | null>;
} => ({
	put: async () => undefined,
	get: async () => bytes,
	delete: async () => undefined,
	createMultipartUpload: async () => "upload-a",
	uploadPart: async () => "etag-a",
	completeMultipartUpload: async () => undefined,
	abortMultipartUpload: async () => undefined,
	head: async () => ({ size: bytes.length }),
	openStream: async (_fileKey, range) =>
		new ReadableStream({
			start(controller) {
				const start = range?.offset ?? 0;
				const end = range ? start + range.length : bytes.length;
				controller.enqueue(bytes.slice(start, end));
				controller.close();
			},
		}),
});
const grants = { findByTenantUser: async () => actor.grants };

describe("streamSourceMediaContent", () => {
	const noRegistrantOrganizations = { findByTenantUserIds: async () => [] };
	const streamSourceMediaContent = async (
		deps: Parameters<StreamSourceMediaContent>[0],
		input: Parameters<StreamSourceMediaContent>[1],
	) =>
		(
			(await import(streamSourceMediaContentModule)) as {
				streamSourceMediaContent: StreamSourceMediaContent;
			}
		).streamSourceMediaContent(
			{ tenantUserOrganizations: noRegistrantOrganizations, ...deps },
			input,
		);
	it.each([
		[null, 200, "0-6", 7, [0, 1, 2, 3, 4, 5, 6]],
		["bytes=2-5", 206, "2-5", 4, [2, 3, 4, 5]],
		["bytes=-3", 206, "4-6", 3, [4, 5, 6]],
		["bytes=4-", 206, "4-6", 3, [4, 5, 6]],
	] as const)(
		"streams %s",
		async (range, status, contentRange, _size, expected) => {
			const result = await streamSourceMediaContent(
				{ sourceMedia: repository(), grants, files: storage() },
				{ actor, tenantId: "tenant-a", id: "media-a", range },
			);
			expect(result.ok).toBe(true);
			if (result.ok) {
				expect(result.value.start).toBe(Number(contentRange.split("-")[0]));
				expect(result.value.end).toBe(Number(contentRange.split("-")[1]));
				expect(result.value.size).toBe(7);
				expect(result.value.partial).toBe(status === 206);
				expect(
					Array.from(
						new Uint8Array(
							await new Response(result.value.stream).arrayBuffer(),
						),
					),
				).toEqual(expected);
			}
		},
	);
	it.each([
		"bytes=999-",
		"bytes=5-2",
		"bytes=1-2,4-5",
		"items=0-2",
		"bytes=-0",
	] as const)("rejects unsatisfiable range %s with size", async (range) => {
		const result = await streamSourceMediaContent(
			{ sourceMedia: repository(), grants, files: storage() },
			{ actor, tenantId: "tenant-a", id: "media-a", range },
		);
		expect(result).toEqual({
			ok: false,
			error: { reason: "range_not_satisfiable", size: 7 },
		});
	});
	it("returns not_found for another tenant and forbidden for missing permission", async () => {
		expect(
			await streamSourceMediaContent(
				{ sourceMedia: repository(null), grants, files: storage() },
				{ actor, tenantId: "tenant-b", id: "media-a", range: null },
			),
		).toEqual({ ok: false, error: { reason: "not_found" } });
		expect(
			await streamSourceMediaContent(
				{
					sourceMedia: repository(),
					grants: { findByTenantUser: async () => [] },
					files: storage(),
				},
				{ actor, tenantId: "tenant-a", id: "media-a", range: null },
			),
		).toEqual({ ok: false, error: { reason: "forbidden" } });
	});
	it("checks the view permission against the registrant's organizations", async () => {
		const registrantOrganizations = {
			findByTenantUserIds: async () => [
				{
					id: "link-a",
					tenantId: "tenant-a",
					tenantUserId: "user-b",
					organizationId: "org-a",
				},
			],
		};
		const organizationActor = (organizationId: string): PermissionActor => ({
			...actor,
			grants: [
				{
					roleKind: "custom",
					permissionCode: "media",
					operations: ["view"],
					visibleScope: "organization",
					roleOrganizationIds: [organizationId],
				},
			],
		});
		const registeredByOther = { ...media, registeredByTenantUserId: "user-b" };
		expect(
			await streamSourceMediaContent(
				{
					sourceMedia: repository(registeredByOther),
					grants: { findByTenantUser: async () => actor.grants },
					files: storage(),
					tenantUserOrganizations: registrantOrganizations,
				},
				{
					actor: organizationActor("org-a"),
					tenantId: "tenant-a",
					id: "media-a",
					range: null,
				},
			),
		).toMatchObject({ ok: true, value: { size: 7 } });
		expect(
			await streamSourceMediaContent(
				{
					sourceMedia: repository(registeredByOther),
					grants: { findByTenantUser: async () => actor.grants },
					files: storage(),
					tenantUserOrganizations: registrantOrganizations,
				},
				{
					actor: organizationActor("org-b"),
					tenantId: "tenant-a",
					id: "media-a",
					range: null,
				},
			),
		).toEqual({ ok: false, error: { reason: "forbidden" } });
	});
});
