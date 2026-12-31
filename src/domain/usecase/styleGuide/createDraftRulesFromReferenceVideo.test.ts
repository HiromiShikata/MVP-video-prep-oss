import { describe, expect, it } from "vitest";
import { createDraftRulesFromReferenceVideo } from "./createDraftRulesFromReferenceVideo";
import type { PermissionActor } from "../../entity/permissionDecision";
import type { ExternalServiceError } from "../adapter-interface/external/ExternalServiceError";
const actor: PermissionActor = {
	isSuperAdmin: false,
	tenantId: "tenant-a",
	tenantUserId: "user-a",
	tenantUserStatus: "active",
	grants: [
		{
			roleKind: "custom",
			permissionCode: "style_guide",
			operations: ["edit"],
			visibleScope: "tenant",
			roleOrganizationIds: [],
		},
	],
};
const video = {
	id: "video-a",
	styleGuideId: "guide-a",
	fileKey: "tenants/tenant-a/reference-videos/video-a",
	durationSeconds: 45,
	kind: "finished" as const,
};
describe("createDraftRulesFromReferenceVideo", () => {
	it("derives three draft rules from transcript and observation", async () => {
		const result = await createDraftRulesFromReferenceVideo(
			{
				styleGuides: {
					findById: async () => ({
						id: "guide-a",
						tenantId: "tenant-a",
						name: "Example Guide",
						updatedAt: "2026-01-01T00:00:00Z",
					}),
					findReferenceVideo: async () => video,
					saveRule: async () => undefined,
				},
				grants: { findByTenantUser: async () => actor.grants },
				transcription: {
					transcribe: async () => ({
						ok: true,
						value: [
							{ startMs: 0, endMs: 1000, text: "short" },
							{ startMs: 1000, endMs: 2000, text: "longest subtitle" },
						],
					}),
				},
				imageReader: {
					readSubtitlePosition: async () => ({ ok: true, value: null }),
					readObservation: async () => ({
						ok: true,
						value: {
							durationSeconds: 45,
							subtitlePosition: "bottom",
							maxSubtitleCharsPerLine: 20,
						},
					}),
				},
			},
			{
				actor,
				tenantId: "tenant-a",
				styleGuideId: "guide-a",
				referenceVideoId: "video-a",
				newRuleId: () => `rule-${Math.random()}`,
			},
		);
		expect(result.ok).toBe(true);
		expect(result.ok && result.value).toHaveLength(3);
		expect(
			result.ok && result.value.every((rule) => rule.status === "draft"),
		).toBe(true);
	});
	it("stores nothing when transcription fails", async () => {
		let saved = false;
		const result = await createDraftRulesFromReferenceVideo(
			{
				styleGuides: {
					findById: async () => ({
						id: "guide-a",
						tenantId: "tenant-a",
						name: "Example Guide",
						updatedAt: "2026-01-01T00:00:00Z",
					}),
					findReferenceVideo: async () => video,
					saveRule: async () => {
						saved = true;
					},
				},
				grants: { findByTenantUser: async () => actor.grants },
				transcription: {
					transcribe: async () => ({
						ok: false,
						error: { reason: "service_failed" } satisfies ExternalServiceError,
					}),
				},
				imageReader: {
					readSubtitlePosition: async () => ({ ok: true, value: null }),
					readObservation: async () => ({
						ok: true,
						value: {
							durationSeconds: 45,
							subtitlePosition: "bottom",
							maxSubtitleCharsPerLine: 20,
						},
					}),
				},
			},
			{
				actor,
				tenantId: "tenant-a",
				styleGuideId: "guide-a",
				referenceVideoId: "video-a",
				newRuleId: () => "rule-a",
			},
		);
		expect(result).toEqual({ ok: false, error: { reason: "service_failed" } });
		expect(saved).toBe(false);
	});
});
