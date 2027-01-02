import { describe, expect, it } from "vitest";
import { createDraftRulesFromReferenceVideo } from "./createDraftRulesFromReferenceVideo";
import type { PermissionActor } from "../../entity/permissionDecision";
import type { ExternalServiceError } from "../adapter-interface/external/ExternalServiceError";
import type { ImageReader } from "../adapter-interface/external/ImageReader";
import type { TranscriptionService } from "../adapter-interface/external/TranscriptionService";
import type { ClipObservation } from "../../entity/clipCandidateCheck";
import type { TranscriptSegment } from "../../entity/sourceMediaTranscript";
import type { StyleGuideRule } from "../../entity/styleGuideRule";
import { InMemoryTenantUserOrganizationRepository } from "../testDoubles";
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
				files: { head: async () => ({ size: 1 }) },
				styleGuides: {
					findRules: async () => [],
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
				tenantUserOrganizations: new InMemoryTenantUserOrganizationRepository(),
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
					readSubtitlePosition: async () => ({
						ok: true as const,
						value: null,
					}),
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
				files: { head: async () => ({ size: 1 }) },
				styleGuides: {
					findRules: async () => [],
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
				tenantUserOrganizations: new InMemoryTenantUserOrganizationRepository(),
				transcription: {
					transcribe: async () => ({
						ok: false,
						error: { reason: "service_failed" } satisfies ExternalServiceError,
					}),
				},
				imageReader: {
					readSubtitlePosition: async () => ({
						ok: true as const,
						value: null,
					}),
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
	it("refreshes each draft kind in place without duplicates", async () => {
		const stored: StyleGuideRule[] = [];
		let transcriptCalls = 0;
		let observationCalls = 0;
		const segments: readonly TranscriptSegment[] = [
			{ startMs: 0, endMs: 1000, text: "updated subtitle" },
		];
		const observation: ClipObservation = {
			durationSeconds: 60,
			subtitlePosition: "top",
			maxSubtitleCharsPerLine: null,
		};
		const transcription: TranscriptionService = {
			transcribe: async () => {
				transcriptCalls += 1;
				return { ok: true, value: segments };
			},
		};
		const imageReader: ImageReader = {
			readSubtitlePosition: async () => ({ ok: true as const, value: null }),
			readObservation: async () => {
				observationCalls += 1;
				return { ok: true, value: observation };
			},
		};
		const result = await createDraftRulesFromReferenceVideo(
			{
				files: { head: async () => ({ size: 1 }) },
				styleGuides: {
					findById: async () => ({
						id: "guide-a",
						tenantId: "tenant-a",
						name: "Example Guide",
						updatedAt: "2026-01-01T00:00:00Z",
					}),
					findReferenceVideo: async () => video,
					findRules: async () => stored,
					saveRule: async (rule) => {
						const index = stored.findIndex(
							(existing) => existing.value.itemCode === rule.value.itemCode,
						);
						if (index < 0) stored.push(rule);
						else stored[index] = rule;
					},
				},
				grants: { findByTenantUser: async () => actor.grants },
				tenantUserOrganizations: new InMemoryTenantUserOrganizationRepository(),
				transcription,
				imageReader,
			},
			{
				actor,
				tenantId: "tenant-a",
				styleGuideId: "guide-a",
				referenceVideoId: "video-a",
				newRuleId: (() => {
					let id = 0;
					return () => `rule-${++id}`;
				})(),
			},
		);
		const firstIds = result.ok ? result.value.map((rule) => rule.id) : [];
		const second = await createDraftRulesFromReferenceVideo(
			{
				files: { head: async () => ({ size: 1 }) },
				styleGuides: {
					findById: async () => ({
						id: "guide-a",
						tenantId: "tenant-a",
						name: "Example Guide",
						updatedAt: "2026-01-01T00:00:00Z",
					}),
					findReferenceVideo: async () => video,
					findRules: async () => stored,
					saveRule: async (rule) => {
						const index = stored.findIndex(
							(existing) => existing.value.itemCode === rule.value.itemCode,
						);
						if (index < 0) stored.push(rule);
						else stored[index] = rule;
					},
				},
				grants: { findByTenantUser: async () => actor.grants },
				tenantUserOrganizations: new InMemoryTenantUserOrganizationRepository(),
				transcription,
				imageReader,
			},
			{
				actor,
				tenantId: "tenant-a",
				styleGuideId: "guide-a",
				referenceVideoId: "video-a",
				newRuleId: () => "unused-new-rule",
			},
		);
		expect(result.ok).toBe(true);
		expect(second.ok).toBe(true);
		expect(stored).toHaveLength(3);
		expect(second.ok && second.value.map((rule) => rule.id)).toEqual(firstIds);
		expect(transcriptCalls).toBe(2);
		expect(observationCalls).toBe(2);
	});
	it("preserves a confirmed rule of the same kind", async () => {
		const confirmed: StyleGuideRule = {
			id: "confirmed-duration",
			styleGuideId: "guide-a",
			status: "confirmed",
			value: { itemCode: "duration", targetSeconds: 10 },
		};
		const stored: StyleGuideRule[] = [confirmed];
		const transcription: TranscriptionService = {
			transcribe: async () => ({
				ok: true,
				value: [{ startMs: 0, endMs: 1000, text: "subtitle" }],
			}),
		};
		const imageReader: ImageReader = {
			readSubtitlePosition: async () => ({ ok: true as const, value: null }),
			readObservation: async () => ({
				ok: true,
				value: {
					durationSeconds: 60,
					subtitlePosition: "top",
					maxSubtitleCharsPerLine: 20,
				},
			}),
		};
		const result = await createDraftRulesFromReferenceVideo(
			{
				files: { head: async () => ({ size: 1 }) },
				styleGuides: {
					findById: async () => ({
						id: "guide-a",
						tenantId: "tenant-a",
						name: "Example Guide",
						updatedAt: "2026-01-01T00:00:00Z",
					}),
					findReferenceVideo: async () => video,
					findRules: async () => stored,
					saveRule: async (rule) => {
						stored.push(rule);
					},
				},
				grants: { findByTenantUser: async () => actor.grants },
				tenantUserOrganizations: new InMemoryTenantUserOrganizationRepository(),
				transcription,
				imageReader,
			},
			{
				actor,
				tenantId: "tenant-a",
				styleGuideId: "guide-a",
				referenceVideoId: "video-a",
				newRuleId: () => "new-rule",
			},
		);
		expect(result.ok).toBe(true);
		expect(stored.filter((rule) => rule.value.itemCode === "duration")).toEqual(
			[confirmed],
		);
	});
});
