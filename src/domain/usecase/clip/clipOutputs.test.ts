import { describe, expect, it } from "vitest";
import { parseCsv } from "../../csv";
import { downloadExport, requestExport } from "./exportClipFile";
import { getClipCandidate, updateClipCandidate } from "./clipCandidates";
import { getClipSubtitles, replaceClipSubtitles } from "./clipSubtitles";
import { runClipChecks } from "./clipChecks";
import { neutralizeSpreadsheetFormula } from "../../entity/clipExportJob";
import type { StyleGuideRule } from "../../entity/styleGuideRule";
import {
	actorWith,
	candidateFixture,
	createClipFakes,
	FakeImageReader,
	fullClipActor,
	grantFor,
	mediaFixture,
	ownerUserId,
	subtitleLines,
	tenantId,
} from "../../../../tests/support/clipTestDoubles";

const setup = () => {
	const fakes = createClipFakes();
	fakes.state.media.set("media-a", mediaFixture({ durationSeconds: 900 }));
	fakes.state.candidates.set("candidate-a", {
		...candidateFixture(),
		tenantId,
	});
	return fakes;
};

const viewDeps = (fakes: ReturnType<typeof createClipFakes>) => ({
	sourceMedia: fakes.sourceMedia,
	tenantUserOrganizations: fakes.tenantUserOrganizations,
	clipCandidates: fakes.clipCandidates,
	subtitleDrafts: fakes.subtitleDrafts,
});

describe("candidate reads and updates", () => {
	it("returns not_found for a candidate of another tenant, even with full permissions", async () => {
		const fakes = setup();
		const result = await getClipCandidate(viewDeps(fakes), {
			actor: fullClipActor(),
			tenantId: "tenant-b",
			clipCandidateId: "candidate-a",
		});
		expect(result).toEqual({ ok: false, error: { reason: "not_found" } });
	});

	it("refuses a user with own scope on media another user registered", async () => {
		const fakes = setup();
		const actor = actorWith([grantFor("media", ["view"], "own")], "user-b");
		const result = await getClipCandidate(viewDeps(fakes), {
			actor,
			tenantId,
			clipCandidateId: "candidate-a",
		});
		expect(result).toEqual({ ok: false, error: { reason: "forbidden" } });
	});

	it("adopts once, reports a repeat as already in status, and revises within the media", async () => {
		const fakes = setup();
		const deps = {
			sourceMedia: fakes.sourceMedia,
			tenantUserOrganizations: fakes.tenantUserOrganizations,
			clipCandidates: fakes.clipCandidates,
		};
		const adopted = await updateClipCandidate(deps, {
			actor: fullClipActor(),
			tenantId,
			clipCandidateId: "candidate-a",
			update: { action: "adopt" },
		});
		expect(adopted.ok && adopted.value.status).toBe("adopted");
		expect(
			await updateClipCandidate(deps, {
				actor: fullClipActor(),
				tenantId,
				clipCandidateId: "candidate-a",
				update: { action: "adopt" },
			}),
		).toEqual({ ok: false, error: { reason: "already_in_status" } });
		const revised = await updateClipCandidate(deps, {
			actor: fullClipActor(),
			tenantId,
			clipCandidateId: "candidate-a",
			update: { action: "revise", startSeconds: 50, endSeconds: 60 },
		});
		expect(
			revised.ok && [revised.value.startSeconds, revised.value.endSeconds],
		).toEqual([50, 60]);
		expect(
			await updateClipCandidate(deps, {
				actor: fullClipActor(),
				tenantId,
				clipCandidateId: "candidate-a",
				update: { action: "revise", startSeconds: 60, endSeconds: 50 },
			}),
		).toEqual({
			ok: false,
			error: { reason: "invalid_input", detail: "end_not_after_start" },
		});
	});
});

describe("subtitle drafts", () => {
	const deps = (fakes: ReturnType<typeof createClipFakes>) => ({
		sourceMedia: fakes.sourceMedia,
		tenantUserOrganizations: fakes.tenantUserOrganizations,
		clipCandidates: fakes.clipCandidates,
		subtitleDrafts: fakes.subtitleDrafts,
		transcriptSegments: fakes.transcriptSegments,
	});

	it.each([
		{
			name: "stores lines inside the clip",
			lines: [{ startMs: 0, endMs: 1000, text: "Hello" }],
			ok: true,
		},
		{
			name: "refuses overlapping lines",
			lines: [
				{ startMs: 0, endMs: 2000, text: "A" },
				{ startMs: 1000, endMs: 3000, text: "B" },
			],
			ok: false,
		},
		{
			name: "refuses a line past the clip end",
			lines: [{ startMs: 0, endMs: 31_000, text: "Late" }],
			ok: false,
		},
	])("$name", async ({ lines, ok }) => {
		const fakes = setup();
		const result = await replaceClipSubtitles(deps(fakes), {
			actor: fullClipActor(),
			tenantId,
			clipCandidateId: "candidate-a",
			lines,
		});
		expect(result.ok).toBe(ok);
		const read = await getClipSubtitles(deps(fakes), {
			actor: fullClipActor(),
			tenantId,
			clipCandidateId: "candidate-a",
		});
		expect(read.ok && read.value.lines.length).toBe(ok ? 1 : 0);
	});
});

describe("checks against the confirmed style guide rules", () => {
	it("judges duration as an upper limit, subtitle position from a frame, and characters per line", async () => {
		const fakes = setup();
		fakes.state.styleGuides.set("guide-a", {
			id: "guide-a",
			tenantId,
			name: "Guide",
			updatedAt: "2026-01-01T00:00:00.000Z",
		});
		fakes.state.rules.set("guide-a", [
			{
				id: "rule-duration",
				styleGuideId: "guide-a",
				status: "confirmed",
				value: { itemCode: "duration", targetSeconds: 30 },
			},
			{
				id: "rule-position",
				styleGuideId: "guide-a",
				status: "confirmed",
				value: { itemCode: "subtitle_position", position: "bottom" },
			},
			{
				id: "rule-chars",
				styleGuideId: "guide-a",
				status: "confirmed",
				value: { itemCode: "subtitle_chars_per_line", maxCharsPerLine: 5 },
			},
		]);
		fakes.state.frames.set("media-a/0", {
			tenantId,
			sourceMediaId: "media-a",
			atSeconds: 0,
			fileKey: "frames/0.png",
		});
		await replaceClipSubtitles(
			{
				sourceMedia: fakes.sourceMedia,
				tenantUserOrganizations: fakes.tenantUserOrganizations,
				clipCandidates: fakes.clipCandidates,
				subtitleDrafts: fakes.subtitleDrafts,
				transcriptSegments: fakes.transcriptSegments,
			},
			{
				actor: fullClipActor(),
				tenantId,
				clipCandidateId: "candidate-a",
				lines: [
					{ startMs: 0, endMs: 1000, text: "Short" },
					{ startMs: 1000, endMs: 2000, text: "Toolong" },
				],
			},
		);
		const result = await runClipChecks(
			{
				sourceMedia: fakes.sourceMedia,
				tenantUserOrganizations: fakes.tenantUserOrganizations,
				clipCandidates: fakes.clipCandidates,
				subtitleDrafts: fakes.subtitleDrafts,
				styleGuides: fakes.styleGuides,
				frames: fakes.frames,
				checks: fakes.checks,
				imageReader: new FakeImageReader("bottom"),
			},
			{
				actor: fullClipActor(),
				tenantId,
				clipCandidateId: "candidate-a",
				styleGuideId: "guide-a",
				visibleStyleGuides: [...fakes.state.styleGuides.values()],
			},
		);
		expect(
			result.ok &&
				result.value.items.map((item) => [
					item.check.itemCode,
					item.check.verdict,
				]),
		).toEqual([
			["duration", "match"],
			["subtitle_position", "match"],
			["subtitle_chars_per_line", "fix"],
		]);
	});

	it("leaves the position undecided when no frame exists", async () => {
		const fakes = setup();
		fakes.state.styleGuides.set("guide-a", {
			id: "guide-a",
			tenantId,
			name: "Guide",
			updatedAt: "2026-01-01T00:00:00.000Z",
		});
		fakes.state.rules.set("guide-a", [
			{
				id: "rule-position",
				styleGuideId: "guide-a",
				status: "confirmed",
				value: { itemCode: "subtitle_position", position: "top" },
			},
		]);
		const result = await runClipChecks(
			{
				sourceMedia: fakes.sourceMedia,
				tenantUserOrganizations: fakes.tenantUserOrganizations,
				clipCandidates: fakes.clipCandidates,
				subtitleDrafts: fakes.subtitleDrafts,
				styleGuides: fakes.styleGuides,
				frames: fakes.frames,
				checks: fakes.checks,
				imageReader: new FakeImageReader("top"),
			},
			{
				actor: fullClipActor(),
				tenantId,
				clipCandidateId: "candidate-a",
				styleGuideId: "guide-a",
				visibleStyleGuides: [...fakes.state.styleGuides.values()],
			},
		);
		expect(
			result.ok &&
				result.value.items.map((item) => [
					item.check.itemCode,
					item.check.verdict,
				]),
		).toEqual([
			["duration", "undecided"],
			["subtitle_position", "undecided"],
			["subtitle_chars_per_line", "undecided"],
		]);
	});

	it("lists all three items, with undecided for each item the guide does not register", async () => {
		const cases: readonly {
			name: string;
			rules: readonly StyleGuideRule[];
			expected: readonly (readonly [string, string])[];
		}[] = [
			{
				name: "no rules",
				rules: [],
				expected: [
					["duration", "undecided"],
					["subtitle_position", "undecided"],
					["subtitle_chars_per_line", "undecided"],
				],
			},
			{
				name: "one rule",
				rules: [
					{
						id: "rule-duration",
						styleGuideId: "guide-a",
						status: "confirmed",
						value: { itemCode: "duration", targetSeconds: 30 },
					},
				],
				expected: [
					["duration", "match"],
					["subtitle_position", "undecided"],
					["subtitle_chars_per_line", "undecided"],
				],
			},
		];
		for (const testCase of cases) {
			const fakes = setup();
			fakes.state.styleGuides.set("guide-a", {
				id: "guide-a",
				tenantId,
				name: "Guide",
				updatedAt: "2026-01-01T00:00:00.000Z",
			});
			fakes.state.rules.set("guide-a", [...testCase.rules]);
			const result = await runClipChecks(
				{
					sourceMedia: fakes.sourceMedia,
					tenantUserOrganizations: fakes.tenantUserOrganizations,
					clipCandidates: fakes.clipCandidates,
					subtitleDrafts: fakes.subtitleDrafts,
					styleGuides: fakes.styleGuides,
					frames: fakes.frames,
					checks: fakes.checks,
					imageReader: new FakeImageReader("bottom"),
				},
				{
					actor: fullClipActor(),
					tenantId,
					clipCandidateId: "candidate-a",
					styleGuideId: "guide-a",
					visibleStyleGuides: [...fakes.state.styleGuides.values()],
				},
			);
			expect({
				name: testCase.name,
				rows:
					result.ok &&
					result.value.items.map((item) => [
						item.check.itemCode,
						item.check.verdict,
					]),
			}).toEqual({ name: testCase.name, rows: testCase.expected });
		}
	});
});

describe("exports", () => {
	const exportDeps = (fakes: ReturnType<typeof createClipFakes>) => ({
		sourceMedia: fakes.sourceMedia,
		tenantUserOrganizations: fakes.tenantUserOrganizations,
		clipCandidates: fakes.clipCandidates,
		subtitleDrafts: fakes.subtitleDrafts,
		exportJobs: fakes.exportJobs,
		files: fakes.files,
		clock: fakes.clock,
	});

	it("exports SRT only for an adopted candidate and refuses a proposed one", async () => {
		const fakes = setup();
		const notAdopted = await requestExport(exportDeps(fakes), {
			actor: fullClipActor(),
			tenantId,
			exportJobId: "job-1",
			request: { format: "srt", clipCandidateIds: ["candidate-a"] },
		});
		expect(notAdopted).toEqual({
			ok: false,
			error: { reason: "candidate_not_adopted" },
		});

		fakes.state.candidates.set("candidate-a", {
			...candidateFixture({ status: "adopted" }),
			tenantId,
		});
		fakes.state.drafts.set("candidate-a", {
			tenantId,
			draft: { id: "draft-a", clipCandidateId: "candidate-a", status: "draft" },
			lines: subtitleLines([0, 1500, "First line"], [1600, 3000, "Second"]),
		});
		const result = await requestExport(exportDeps(fakes), {
			actor: fullClipActor(),
			tenantId,
			exportJobId: "job-2",
			request: { format: "srt", clipCandidateIds: ["candidate-a"] },
		});
		expect(result.ok && result.value.status).toEqual({ kind: "completed" });
		const file = await downloadExport(exportDeps(fakes), {
			actor: fullClipActor(),
			tenantId,
			exportJobId: "job-2",
		});
		expect(file.ok && new TextDecoder().decode(file.value.body)).toBe(
			"1\n00:00:00,000 --> 00:00:01,500\nFirst line\n\n2\n00:00:01,600 --> 00:00:03,000\nSecond\n",
		);
	});

	it("exports SRT for several adopted candidates as one file, shifting each later candidate by the length of the clips before it", async () => {
		const fakes = setup();
		fakes.state.candidates.set("candidate-a", {
			...candidateFixture({ status: "adopted" }),
			tenantId,
		});
		fakes.state.drafts.set("candidate-a", {
			tenantId,
			draft: { id: "draft-a", clipCandidateId: "candidate-a", status: "draft" },
			lines: subtitleLines([0, 1500, "First line"]),
		});
		fakes.state.candidates.set("candidate-b", {
			...candidateFixture({
				id: "candidate-b",
				startSeconds: 100,
				endSeconds: 105,
				status: "adopted",
			}),
			tenantId,
		});
		fakes.state.drafts.set("candidate-b", {
			tenantId,
			draft: { id: "draft-b", clipCandidateId: "candidate-b", status: "draft" },
			lines: subtitleLines([0, 2000, "Second"]),
		});
		const result = await requestExport(exportDeps(fakes), {
			actor: fullClipActor(),
			tenantId,
			exportJobId: "job-5",
			request: {
				format: "srt",
				clipCandidateIds: ["candidate-a", "candidate-b"],
			},
		});
		expect(result.ok && result.value.status).toEqual({ kind: "completed" });
		const file = await downloadExport(exportDeps(fakes), {
			actor: fullClipActor(),
			tenantId,
			exportJobId: "job-5",
		});
		expect(file.ok && new TextDecoder().decode(file.value.body)).toBe(
			"1\n00:00:00,000 --> 00:00:01,500\nFirst line\n\n2\n00:00:30,000 --> 00:00:32,000\nSecond\n",
		);
	});

	it("refuses an SRT export of an adopted candidate that has no subtitle lines", async () => {
		const fakes = setup();
		fakes.state.candidates.set("candidate-a", {
			...candidateFixture({ status: "adopted" }),
			tenantId,
		});
		const result = await requestExport(exportDeps(fakes), {
			actor: fullClipActor(),
			tenantId,
			exportJobId: "job-3",
			request: { format: "srt", clipCandidateIds: ["candidate-a"] },
		});
		expect(result).toEqual({
			ok: false,
			error: { reason: "subtitle_lines_missing" },
		});
	});

	it.each([
		{ title: '=HYPERLINK("x")', expected: '\'=HYPERLINK("x")' },
		{ title: "+1 plus", expected: "'+1 plus" },
		{ title: "-Intro", expected: "'-Intro" },
		{ title: "@cmd", expected: "'@cmd" },
		{ title: "\tTabbed", expected: "'\tTabbed" },
		{ title: "\rReturn", expected: "'\rReturn" },
		{ title: "Opening", expected: "Opening" },
		{ title: "a=b inside", expected: "a=b inside" },
	])("neutralizes the spreadsheet cell for $title", ({ title, expected }) => {
		expect(neutralizeSpreadsheetFormula(title)).toBe(expected);
	});

	it("writes a CSV table whose title cells cannot run as formulas", async () => {
		const fakes = setup();
		fakes.state.candidates.set("candidate-a", {
			...candidateFixture({
				status: "adopted",
				title: "=SUM(A1)",
				reason: "-x",
			}),
			tenantId,
		});
		fakes.state.candidates.set("candidate-b", {
			...candidateFixture({
				id: "candidate-b",
				status: "adopted",
				startSeconds: 50,
				endSeconds: 60,
				title: "Plain",
				reason: "ok",
			}),
			tenantId,
		});
		const result = await requestExport(exportDeps(fakes), {
			actor: fullClipActor(),
			tenantId,
			exportJobId: "job-csv",
			request: {
				format: "csv",
				clipCandidateIds: ["candidate-a", "candidate-b"],
			},
		});
		expect(result.ok).toBe(true);
		const file = await downloadExport(exportDeps(fakes), {
			actor: fullClipActor(),
			tenantId,
			exportJobId: "job-csv",
		});
		if (!file.ok) {
			return;
		}
		const rows = parseCsv(new TextDecoder().decode(file.value.body)).map(
			(record) => record.cells,
		);
		expect(rows[0]).toEqual(["No", "Title", "Start", "End", "Reason"]);
		expect(rows[1]?.[1]).toBe("'=SUM(A1)");
		expect(rows[1]?.[4]).toBe("'-x");
		expect(rows[2]?.[1]).toBe("Plain");
	});

	it("refuses an export for a user without the export permission", async () => {
		const fakes = setup();
		fakes.state.candidates.set("candidate-a", {
			...candidateFixture({ status: "adopted" }),
			tenantId,
		});
		const result = await requestExport(exportDeps(fakes), {
			actor: actorWith([grantFor("media", ["view"])], ownerUserId),
			tenantId,
			exportJobId: "job-x",
			request: { format: "csv", clipCandidateIds: ["candidate-a"] },
		});
		expect(result).toEqual({ ok: false, error: { reason: "forbidden" } });
	});
});
