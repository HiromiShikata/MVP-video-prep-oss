import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { D1ClipCandidateCheckRepository } from "./D1ClipCandidateCheckRepository";
import { D1ClipCandidateRepository } from "./D1ClipCandidateRepository";
import { D1ClipGenerationWindowRepository } from "./D1ClipGenerationWindowRepository";
import { D1ClipSubtitleDraftRepository } from "./D1ClipSubtitleDraftRepository";
import { D1SourceMediaAudioChunkRepository } from "./D1SourceMediaAudioChunkRepository";
import { D1SourceMediaDataRepository } from "./D1SourceMediaDataRepository";
import { D1SourceMediaFrameRepository } from "./D1SourceMediaFrameRepository";
import { D1StyleGuideReader } from "./D1StyleGuideReader";
import { D1TranscriptSegmentRepository } from "./D1TranscriptSegmentRepository";
import { D1ClipExportJobRepository } from "./D1ClipExportJobRepository";
import { openLocalEnv } from "./testDatabase";

type Local = Awaited<ReturnType<typeof openLocalEnv>>;
let local: Local;

beforeAll(async () => {
	local = await openLocalEnv();
});

afterAll(async () => {
	await local.dispose();
});

const candidate = (id: string, mediaId: string, start: number) => ({
	id,
	sourceMediaId: mediaId,
	startSeconds: start,
	endSeconds: start + 10,
	title: `Title ${id}`,
	reason: "Reason",
	status: "proposed" as const,
});

describe("D1 clip repositories", () => {
	it("round trips an export filename without recomputing it", async () => {
		const repository = new D1ClipExportJobRepository(local.env.DB);
		await repository.save({
			id: "export-file-name",
			tenantId: "tenant-a",
			sourceMediaId: "m-1",
			clipCandidateId: null,
			clipCandidateIds: [],
			format: "srt",
			status: { kind: "completed" },
			fileKey: "exports/export-file-name.srt",
			fileName: "字幕A.srt",
		});
		expect(
			(await repository.findById("tenant-a", "export-file-name"))?.fileName,
		).toBe("字幕A.srt");
	});
	it("inserts candidates once, updates them, and reads them only within their tenant", async () => {
		const repository = new D1ClipCandidateRepository(local.env.DB);
		expect(
			await repository.insertIfAbsent("tenant-a", candidate("c-1", "m-1", 5)),
		).toBe(true);
		expect(
			await repository.insertIfAbsent("tenant-a", candidate("c-1", "m-1", 99)),
		).toBe(false);
		await repository.save("tenant-a", {
			...candidate("c-1", "m-1", 5),
			status: "adopted",
		});
		expect((await repository.findById("tenant-a", "c-1"))?.status).toBe(
			"adopted",
		);
		expect(await repository.findById("tenant-b", "c-1")).toBeNull();
		expect(
			(await repository.findBySourceMedia("tenant-a", "m-1")).map(
				(item) => item.id,
			),
		).toEqual(["c-1"]);
	});

	it("replaces subtitle lines atomically and reads them in order", async () => {
		const repository = new D1ClipSubtitleDraftRepository(local.env.DB);
		await repository.save({
			tenantId: "tenant-a",
			draft: { id: "d-1", clipCandidateId: "c-1", status: "draft" },
			lines: [
				{
					id: "l-1",
					subtitleDraftId: "d-1",
					startMs: 0,
					endMs: 1000,
					text: "One",
				},
				{
					id: "l-2",
					subtitleDraftId: "d-1",
					startMs: 1000,
					endMs: 2000,
					text: "Two",
				},
			],
		});
		await repository.save({
			tenantId: "tenant-a",
			draft: { id: "d-1", clipCandidateId: "c-1", status: "draft" },
			lines: [
				{
					id: "l-3",
					subtitleDraftId: "d-1",
					startMs: 0,
					endMs: 500,
					text: "Only",
				},
			],
		});
		const stored = await repository.findByClipCandidate("tenant-a", "c-1");
		expect(stored?.lines.map((line) => line.text)).toEqual(["Only"]);
		expect(await repository.findByClipCandidate("tenant-b", "c-1")).toBeNull();
	});

	it("replaces the stored check run of a candidate and reads it back with its snapshots", async () => {
		const repository = new D1ClipCandidateCheckRepository(local.env.DB);
		const row = (id: string, verdict: "match" | "fix" | "undecided") => ({
			check: {
				id,
				clipCandidateId: "c-1",
				styleGuideId: "g-1",
				itemCode: "duration" as const,
				verdict,
			},
			rule: { itemCode: "duration" as const, targetSeconds: 10 },
			observation: {
				durationSeconds: 12,
				subtitlePosition: null,
				maxSubtitleCharsPerLine: null,
			},
		});
		await repository.replaceForClipCandidate("tenant-a", "c-1", {
			styleGuide: { id: "g-1", name: "First" },
			items: [row("k-1", "fix")],
		});
		await repository.replaceForClipCandidate("tenant-a", "c-1", {
			styleGuide: { id: "g-1", name: "Renamed" },
			items: [row("k-2", "match")],
		});
		expect(await repository.findRunByClipCandidate("tenant-a", "c-1")).toEqual({
			styleGuide: { id: "g-1", name: "Renamed" },
			items: [{ ...row("k-2", "match") }],
		});
		expect(
			await repository.findRunByClipCandidate("tenant-b", "c-1"),
		).toBeNull();
	});

	it("stores transcript segments per chunk and replaces a chunk without duplicates", async () => {
		const repository = new D1TranscriptSegmentRepository(local.env.DB);
		await repository.replaceChunk("tenant-a", "m-1", 0, [
			{ startMs: 0, endMs: 1000, text: "a" },
		]);
		await repository.replaceChunk("tenant-a", "m-1", 1, [
			{ startMs: 300_000, endMs: 301_000, text: "b" },
		]);
		await repository.replaceChunk("tenant-a", "m-1", 0, [
			{ startMs: 0, endMs: 900, text: "a2" },
		]);
		expect(await repository.findAll("tenant-a", "m-1")).toEqual([
			{ startMs: 0, endMs: 900, text: "a2" },
			{ startMs: 300_000, endMs: 301_000, text: "b" },
		]);
	});

	it("records generation windows once and lists them", async () => {
		const repository = new D1ClipGenerationWindowRepository(local.env.DB);
		await repository.markDone("tenant-a", "m-1", 0);
		await repository.markDone("tenant-a", "m-1", 0);
		await repository.markDone("tenant-a", "m-1", 2);
		expect(await repository.findDoneIndexes("tenant-a", "m-1")).toEqual([0, 2]);
	});

	it("stores audio chunks and frames and lists them in order", async () => {
		const chunks = new D1SourceMediaAudioChunkRepository(local.env.DB);
		await chunks.save({
			tenantId: "tenant-a",
			sourceMediaId: "m-1",
			chunkIndex: 1,
			fileKey: "a/1.wav",
			startMs: 300_000,
			durationMs: 300_000,
			status: { kind: "waiting" },
		});
		await chunks.save({
			tenantId: "tenant-a",
			sourceMediaId: "m-1",
			chunkIndex: 0,
			fileKey: "a/0.wav",
			startMs: 0,
			durationMs: 300_000,
			status: { kind: "completed" },
		});
		expect(
			(await chunks.findAll("tenant-a", "m-1")).map((chunk) => chunk.fileKey),
		).toEqual(["a/0.wav", "a/1.wav"]);
		const frames = new D1SourceMediaFrameRepository(local.env.DB);
		await frames.save({
			tenantId: "tenant-a",
			sourceMediaId: "m-1",
			atSeconds: 4.5,
			fileKey: "f/4500.png",
		});
		expect(
			(await frames.findAll("tenant-a", "m-1")).map((frame) => frame.atSeconds),
		).toEqual([4.5]);
	});

	it("reads style guide rules as stored", async () => {
		await local.env.DB.prepare("INSERT INTO style_guides VALUES (?,?,?,?,?)")
			.bind("g-1", "tenant-a", "Guide", "2026-01-01T00:00:00.000Z", "user-1")
			.run();
		await local.env.DB.prepare("INSERT INTO style_guide_rules VALUES (?,?,?,?)")
			.bind(
				"r-1",
				"g-1",
				"confirmed",
				JSON.stringify({ itemCode: "duration", targetSeconds: 30 }),
			)
			.run();
		const reader = new D1StyleGuideReader(local.env.DB);
		expect((await reader.findById("tenant-a", "g-1"))?.name).toBe("Guide");
		expect(await reader.findById("tenant-b", "g-1")).toBeNull();
		expect(await reader.findRules("g-1")).toEqual([
			{
				id: "r-1",
				styleGuideId: "g-1",
				status: "confirmed",
				value: { itemCode: "duration", targetSeconds: 30 },
			},
		]);
	});

	it("lists stored file keys and deletes only the rows of one media", async () => {
		const data = new D1SourceMediaDataRepository(local.env.DB);
		await local.env.DB.prepare(
			"INSERT INTO clip_export_jobs VALUES (?,?,?,?,?,?,?)",
		)
			.bind(
				"j-1",
				"tenant-a",
				"m-1",
				null,
				"csv",
				JSON.stringify({ kind: "completed" }),
				"exports/j-1.csv",
			)
			.run();
		expect(await data.listStoredFileKeys("tenant-a", "m-1")).toEqual(
			expect.arrayContaining([
				"a/0.wav",
				"a/1.wav",
				"f/4500.png",
				"exports/j-1.csv",
			]),
		);
		await data.deleteStoredRows("tenant-a", "m-1");
		expect(await data.listStoredFileKeys("tenant-a", "m-1")).toEqual([]);
		expect(
			await new D1TranscriptSegmentRepository(local.env.DB).findAll(
				"tenant-a",
				"m-1",
			),
		).toEqual([]);
		expect(
			await new D1ClipCandidateRepository(local.env.DB).findById(
				"tenant-a",
				"c-1",
			),
		).toBeNull();
	});

	it("deletes an export whose candidates all belong to deleted media", async () => {
		await local.env.DB.prepare(
			"INSERT INTO clip_export_jobs VALUES (?,?,?,?,?,?,?)",
		)
			.bind(
				"job-candidates",
				"tenant-a",
				"m-1",
				null,
				"csv",
				JSON.stringify({ kind: "completed" }),
				"exports/job-candidates.csv",
			)
			.run();
		await local.env.DB.prepare(
			"INSERT INTO clip_export_job_candidates (tenant_id, export_job_id, clip_candidate_id) VALUES (?,?,?)",
		)
			.bind("tenant-a", "job-candidates", "c-1")
			.run();

		const data = new D1SourceMediaDataRepository(local.env.DB);
		await data.deleteStoredRows("tenant-a", "m-1");
		expect(
			await local.env.DB.prepare("SELECT id FROM clip_export_jobs WHERE id=?")
				.bind("job-candidates")
				.first(),
		).toBeNull();
		expect(
			await local.env.DB.prepare(
				"SELECT export_job_id FROM clip_export_job_candidates WHERE export_job_id=?",
			)
				.bind("job-candidates")
				.first(),
		).toBeNull();
	});

	it("removes a mixed export that holds expired-media candidates from R2 and the database", async () => {
		await local.env.DB.batch([
			local.env.DB.prepare(
				"INSERT INTO clip_candidates VALUES (?,?,?,?,?,?,?,?)",
			).bind("candidate-a", "tenant-a", "media-a", 1, 2, "A", "A", "adopted"),
			local.env.DB.prepare(
				"INSERT INTO clip_candidates VALUES (?,?,?,?,?,?,?,?)",
			).bind("candidate-b", "tenant-a", "media-b", 3, 4, "B", "B", "adopted"),
			local.env.DB.prepare(
				"INSERT INTO clip_export_jobs VALUES (?,?,?,?,?,?,?)",
			).bind(
				"mixed-job",
				"tenant-a",
				"media-a",
				null,
				"srt",
				JSON.stringify({ kind: "completed" }),
				"exports/mixed.srt",
			),
			local.env.DB.prepare(
				"INSERT INTO clip_export_jobs VALUES (?,?,?,?,?,?,?)",
			).bind(
				"only-a-job",
				"tenant-a",
				"media-a",
				null,
				"srt",
				JSON.stringify({ kind: "completed" }),
				"exports/only-a.srt",
			),
			local.env.DB.prepare(
				"INSERT INTO clip_export_job_candidates VALUES (?,?,?)",
			).bind("tenant-a", "mixed-job", "candidate-a"),
			local.env.DB.prepare(
				"INSERT INTO clip_export_job_candidates VALUES (?,?,?)",
			).bind("tenant-a", "mixed-job", "candidate-b"),
			local.env.DB.prepare(
				"INSERT INTO clip_export_job_candidates VALUES (?,?,?)",
			).bind("tenant-a", "only-a-job", "candidate-a"),
		]);

		const data = new D1SourceMediaDataRepository(local.env.DB);
		await data.deleteStoredRows("tenant-a", "media-b");

		expect(
			await local.env.DB.prepare("SELECT id FROM clip_export_jobs WHERE id=?")
				.bind("mixed-job")
				.first(),
		).toBeNull();
		expect(
			await local.env.DB.prepare(
				"SELECT clip_candidate_id FROM clip_export_job_candidates WHERE export_job_id=? ORDER BY clip_candidate_id",
			)
				.bind("mixed-job")
				.all(),
		).toMatchObject({ results: [] });
		expect(await data.listStoredFileKeys("tenant-a", "media-a")).toEqual([
			"exports/only-a.srt",
		]);
		expect(
			await local.env.DB.prepare("SELECT id FROM clip_export_jobs WHERE id=?")
				.bind("only-a-job")
				.first(),
		).not.toBeNull();
	});

	it("lists and removes a retained-primary export key when its candidate media expires", async () => {
		await local.env.DB.batch([
			local.env.DB.prepare(
				"INSERT INTO clip_candidates VALUES (?,?,?,?,?,?,?,?)",
			).bind(
				"candidate-a-retention",
				"tenant-a",
				"media-a",
				1,
				2,
				"A",
				"A",
				"adopted",
			),
			local.env.DB.prepare(
				"INSERT INTO clip_export_jobs VALUES (?,?,?,?,?,?,?)",
			).bind(
				"retained-primary-job",
				"tenant-a",
				"media-b",
				null,
				"srt",
				JSON.stringify({ kind: "completed" }),
				"exports/retained-primary.srt",
			),
			local.env.DB.prepare(
				"INSERT INTO clip_export_job_candidates VALUES (?,?,?)",
			).bind("tenant-a", "retained-primary-job", "candidate-a-retention"),
		]);

		const data = new D1SourceMediaDataRepository(local.env.DB);
		expect(await data.listStoredFileKeys("tenant-a", "media-a")).toContain(
			"exports/retained-primary.srt",
		);
		await data.deleteStoredRows("tenant-a", "media-a");
		expect(
			await local.env.DB.prepare("SELECT id FROM clip_export_jobs WHERE id=?")
				.bind("retained-primary-job")
				.first(),
		).toBeNull();
		expect(
			await local.env.DB.prepare(
				"SELECT export_job_id FROM clip_export_job_candidates WHERE export_job_id=?",
			)
				.bind("retained-primary-job")
				.first(),
		).toBeNull();
	});
	it("deletes the export file names of the jobs removed with their source media", async () => {
		const jobs = new D1ClipExportJobRepository(local.env.DB);
		const candidates = new D1ClipCandidateRepository(local.env.DB);
		const data = new D1SourceMediaDataRepository(local.env.DB);
		const countNames = async (): Promise<number> =>
			(
				await local.env.DB.prepare(
					"SELECT COUNT(*) AS count FROM clip_export_job_names WHERE tenant_id=? AND export_job_id=?",
				)
					.bind("tenant-a", "job-names")
					.first<{ count: number }>()
			)?.count ?? -1;
		await candidates.insertIfAbsent(
			"tenant-a",
			candidate("cand-names", "m-names", 1),
		);
		await jobs.save({
			id: "job-names",
			tenantId: "tenant-a",
			sourceMediaId: "m-names",
			clipCandidateId: null,
			clipCandidateIds: ["cand-names"],
			format: "csv",
			status: { kind: "completed" },
			fileKey: "exports/job-names.csv",
			fileName: "names.csv",
		});
		expect(await countNames()).toBe(1);
		await data.deleteStoredRows("tenant-a", "m-names");
		expect(await jobs.findById("tenant-a", "job-names")).toBeNull();
		expect(await countNames()).toBe(0);
	});

	it("counts proposed candidates and fix items per source media in one tenant", async () => {
		const candidates = new D1ClipCandidateRepository(local.env.DB);
		const checks = new D1ClipCandidateCheckRepository(local.env.DB);
		await candidates.insertIfAbsent(
			"tenant-a",
			candidate("cnt-p1", "m-count", 1),
		);
		await candidates.insertIfAbsent(
			"tenant-a",
			candidate("cnt-p2", "m-count", 20),
		);
		await candidates.save("tenant-a", {
			...candidate("cnt-p2", "m-count", 20),
			status: "adopted",
		});
		await candidates.insertIfAbsent(
			"tenant-a",
			candidate("cnt-p3", "m-count-2", 1),
		);
		const row = (
			id: string,
			clipCandidateId: string,
			verdict: "match" | "fix",
		) => ({
			check: {
				id,
				clipCandidateId,
				styleGuideId: "g-1",
				itemCode: "duration" as const,
				verdict,
			},
			rule: { itemCode: "duration" as const, targetSeconds: 10 },
			observation: {
				durationSeconds: 12,
				subtitlePosition: null,
				maxSubtitleCharsPerLine: null,
			},
		});
		await checks.replaceForClipCandidate("tenant-a", "cnt-p1", {
			styleGuide: { id: "g-1", name: "Guide" },
			items: [
				row("cnt-k1", "cnt-p1", "fix"),
				row("cnt-k2", "cnt-p1", "fix"),
				row("cnt-k3", "cnt-p1", "match"),
			],
		});
		await checks.replaceForClipCandidate("tenant-a", "cnt-p2", {
			styleGuide: { id: "g-1", name: "Guide" },
			items: [row("cnt-k4", "cnt-p2", "fix")],
		});
		await checks.replaceForClipCandidate("tenant-a", "cnt-p3", {
			styleGuide: { id: "g-1", name: "Guide" },
			items: [row("cnt-k5", "cnt-p3", "fix")],
		});

		const proposed = await candidates.countProposedBySourceMedia("tenant-a");
		expect(proposed.get("m-count")).toBe(1);
		expect(proposed.get("m-count-2")).toBe(1);
		const fixes = await checks.countFixItemsBySourceMedia("tenant-a");
		expect(fixes.get("m-count")).toBe(3);
		expect(fixes.get("m-count-2")).toBe(1);
		expect(
			(await candidates.countProposedBySourceMedia("tenant-b")).get("m-count"),
		).toBeUndefined();
		expect(
			(await checks.countFixItemsBySourceMedia("tenant-b")).get("m-count"),
		).toBeUndefined();
	});
});
