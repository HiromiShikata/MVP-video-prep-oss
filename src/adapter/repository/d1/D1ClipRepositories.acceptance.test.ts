import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { ClipCandidateStatus } from "../../../domain/entity/clipCandidate";
import { D1ClipCandidateCheckRepository } from "./D1ClipCandidateCheckRepository";
import { D1ClipCandidateRepository } from "./D1ClipCandidateRepository";
import { D1ClipExportJobRepository } from "./D1ClipExportJobRepository";
import { D1ClipGenerationWindowRepository } from "./D1ClipGenerationWindowRepository";
import { D1ClipSubtitleDraftRepository } from "./D1ClipSubtitleDraftRepository";
import { openLocalEnv } from "./testDatabase";

type Local = Awaited<ReturnType<typeof openLocalEnv>>;
let local: Local;

beforeAll(async () => {
	local = await openLocalEnv();
});

afterAll(async () => {
	await local.dispose();
});

const candidate = (
	id: string,
	sourceMediaId: string,
	status: ClipCandidateStatus = "proposed",
) => ({
	id,
	sourceMediaId,
	startSeconds: 5,
	endSeconds: 15,
	title: `Title ${id}`,
	reason: "Reason",
	status,
});

const checkRun = (
	id: string,
	clipCandidateId: string,
	verdict: "match" | "fix",
) => ({
	styleGuide: { id: "guide-1", name: "Guide" },
	items: [
		{
			check: {
				id,
				clipCandidateId,
				styleGuideId: "guide-1",
				itemCode: "duration" as const,
				verdict,
			},
			rule: { itemCode: "duration" as const, targetSeconds: 10 },
			observation: {
				durationSeconds: 12,
				subtitlePosition: null,
				maxSubtitleCharsPerLine: null,
			},
		},
	],
});

describe("D1 clip repository acceptance", () => {
	it("stores, updates, finds, and scopes clip candidates by tenant and source media", async () => {
		const repository = new D1ClipCandidateRepository(local.env.DB);
		const stored = candidate("accept-candidate-1", "accept-media-1");

		expect(await repository.insertIfAbsent("accept-tenant-a", stored)).toBe(
			true,
		);
		expect(await repository.findById("accept-tenant-a", stored.id)).toEqual(
			stored,
		);
		expect(await repository.findById("accept-tenant-b", stored.id)).toBeNull();
		expect(
			await repository.findBySourceMedia(
				"accept-tenant-a",
				stored.sourceMediaId,
			),
		).toEqual([stored]);
		expect(
			await repository.findBySourceMedia("accept-tenant-a", "missing-media"),
		).toEqual([]);

		const adopted = { ...stored, status: "adopted" as const };
		await repository.save("accept-tenant-a", adopted);
		expect(await repository.findById("accept-tenant-a", stored.id)).toEqual(
			adopted,
		);
	});

	it("rejects a duplicate clip candidate without replacing the stored value", async () => {
		const repository = new D1ClipCandidateRepository(local.env.DB);
		const first = candidate(
			"accept-candidate-duplicate",
			"accept-media-duplicate",
		);
		const duplicate = { ...first, title: "Different title", startSeconds: 20 };

		expect(await repository.insertIfAbsent("accept-tenant-a", first)).toBe(
			true,
		);
		expect(await repository.insertIfAbsent("accept-tenant-a", duplicate)).toBe(
			false,
		);
		expect(await repository.findById("accept-tenant-a", first.id)).toEqual(
			first,
		);
	});

	it("counts only proposed candidates grouped by source media within a tenant", async () => {
		const repository = new D1ClipCandidateRepository(local.env.DB);
		await repository.insertIfAbsent(
			"accept-tenant-count",
			candidate("accept-count-proposed", "accept-count-media"),
		);
		await repository.insertIfAbsent(
			"accept-tenant-count",
			candidate("accept-count-adopted", "accept-count-media", "adopted"),
		);
		await repository.insertIfAbsent(
			"accept-tenant-count-other",
			candidate("accept-count-other-tenant", "accept-count-media"),
		);

		expect(
			await repository.countProposedBySourceMedia("accept-tenant-count"),
		).toEqual(new Map([["accept-count-media", 1]]));
		expect(
			await repository.countProposedBySourceMedia("accept-tenant-count-other"),
		).toEqual(new Map([["accept-count-media", 1]]));
	});

	it("saves subtitle drafts with ordered lines, replaces them, and returns null when absent", async () => {
		const repository = new D1ClipSubtitleDraftRepository(local.env.DB);
		await repository.save({
			tenantId: "accept-tenant-a",
			draft: {
				id: "accept-draft-1",
				clipCandidateId: "accept-candidate-subtitle",
				status: "draft",
			},
			lines: [
				{
					id: "accept-line-1",
					subtitleDraftId: "accept-draft-1",
					startMs: 1000,
					endMs: 2000,
					text: "Second",
				},
				{
					id: "accept-line-2",
					subtitleDraftId: "accept-draft-1",
					startMs: 0,
					endMs: 1000,
					text: "First",
				},
			],
		});

		const replacement = {
			tenantId: "accept-tenant-a",
			draft: {
				id: "accept-draft-1",
				clipCandidateId: "accept-candidate-subtitle",
				status: "confirmed" as const,
			},
			lines: [
				{
					id: "accept-line-3",
					subtitleDraftId: "accept-draft-1",
					startMs: 0,
					endMs: 500,
					text: "Only",
				},
			],
		};
		await repository.save(replacement);

		expect(
			await repository.findByClipCandidate(
				"accept-tenant-a",
				"accept-candidate-subtitle",
			),
		).toEqual(replacement);
		expect(
			await repository.findByClipCandidate(
				"accept-tenant-b",
				"accept-candidate-subtitle",
			),
		).toBeNull();
		expect(
			await repository.findByClipCandidate(
				"accept-tenant-a",
				"missing-candidate",
			),
		).toBeNull();
	});

	it("replaces a candidate check run and returns the latest snapshot or null", async () => {
		const repository = new D1ClipCandidateCheckRepository(local.env.DB);
		await repository.replaceForClipCandidate(
			"accept-tenant-a",
			"accept-candidate-check",
			checkRun("accept-check-1", "accept-candidate-check", "fix"),
		);
		await repository.replaceForClipCandidate(
			"accept-tenant-a",
			"accept-candidate-check",
			checkRun("accept-check-2", "accept-candidate-check", "match"),
		);

		expect(
			await repository.findRunByClipCandidate(
				"accept-tenant-a",
				"accept-candidate-check",
			),
		).toEqual(checkRun("accept-check-2", "accept-candidate-check", "match"));
		expect(
			await repository.findRunByClipCandidate(
				"accept-tenant-b",
				"accept-candidate-check",
			),
		).toBeNull();
		expect(
			await repository.findRunByClipCandidate(
				"accept-tenant-a",
				"missing-candidate",
			),
		).toBeNull();
	});

	it("counts fix check items by source media and isolates tenants", async () => {
		const candidates = new D1ClipCandidateRepository(local.env.DB);
		const checks = new D1ClipCandidateCheckRepository(local.env.DB);
		await candidates.insertIfAbsent(
			"accept-tenant-a",
			candidate("accept-check-count", "accept-check-count-media"),
		);
		await checks.replaceForClipCandidate(
			"accept-tenant-a",
			"accept-check-count",
			checkRun("accept-check-count-row", "accept-check-count", "fix"),
		);
		await candidates.insertIfAbsent(
			"accept-tenant-b",
			candidate("accept-check-count-other", "accept-check-count-media"),
		);
		await checks.replaceForClipCandidate(
			"accept-tenant-b",
			"accept-check-count-other",
			checkRun(
				"accept-check-count-other-row",
				"accept-check-count-other",
				"fix",
			),
		);

		expect(await checks.countFixItemsBySourceMedia("accept-tenant-a")).toEqual(
			new Map([["accept-check-count-media", 1]]),
		);
		expect(await checks.countFixItemsBySourceMedia("accept-tenant-b")).toEqual(
			new Map([["accept-check-count-media", 1]]),
		);
	});

	it("saves export jobs, finds one by id, lists tenant history, and returns null when absent", async () => {
		const repository = new D1ClipExportJobRepository(local.env.DB);
		const job = {
			id: "accept-export-1",
			tenantId: "accept-tenant-a",
			sourceMediaId: "accept-export-media",
			clipCandidateIds: ["accept-candidate-1"],
			format: "csv" as const,
			status: { kind: "completed" as const },
			fileKey: "exports/accept-export-1.csv",
			fileName: "clips.csv",
		};
		await repository.save(job);

		expect(await repository.findById("accept-tenant-a", job.id)).toEqual(job);
		expect(await repository.findById("accept-tenant-b", job.id)).toBeNull();
		expect(
			await repository.findById("accept-tenant-a", "missing-export"),
		).toBeNull();
		expect(await repository.findAll("accept-tenant-a")).toEqual([job]);
		expect(await repository.findAll("accept-tenant-b")).toEqual([]);
	});

	it("records each completed generation window once and lists no windows for an unknown media", async () => {
		const repository = new D1ClipGenerationWindowRepository(local.env.DB);
		await repository.markDone("accept-tenant-a", "accept-generation-media", 2);
		await repository.markDone("accept-tenant-a", "accept-generation-media", 2);
		await repository.markDone("accept-tenant-a", "accept-generation-media", 0);

		expect(
			await repository.findDoneIndexes(
				"accept-tenant-a",
				"accept-generation-media",
			),
		).toEqual([0, 2]);
		expect(
			await repository.findDoneIndexes(
				"accept-tenant-b",
				"accept-generation-media",
			),
		).toEqual([]);
		expect(
			await repository.findDoneIndexes("accept-tenant-a", "missing-media"),
		).toEqual([]);
	});
});
