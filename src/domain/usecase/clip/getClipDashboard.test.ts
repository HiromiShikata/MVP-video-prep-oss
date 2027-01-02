import { describe, expect, it } from "vitest";
import {
	actorWith,
	candidateFixture,
	createClipFakes,
	grantFor,
	mediaFixture,
	tenantId,
} from "../../../../tests/support/clipTestDoubles";
import { listExports } from "./exportClipFile";
import { getClipDashboard } from "./getClipDashboard";

const setup = () => {
	const fakes = createClipFakes();
	fakes.state.media.set("media-a", mediaFixture());
	fakes.state.media.set(
		"media-b",
		mediaFixture({
			id: "media-b",
			registeredByTenantUserId: "user-b",
			processingState: { kind: "failed", reason: "AI service failed." },
		}),
	);
	fakes.state.candidates.set("candidate-a", {
		...candidateFixture({ id: "candidate-a", status: "proposed" }),
		tenantId,
	});
	fakes.state.checkRuns.set("candidate-a", {
		styleGuide: { id: "guide-a", name: "Guide" },
		items: [
			{
				check: {
					id: "check-a",
					clipCandidateId: "candidate-a",
					styleGuideId: "guide-a",
					itemCode: "duration",
					verdict: "fix",
				},
				rule: { itemCode: "duration", targetSeconds: 10 },
				observation: {
					durationSeconds: 20,
					subtitlePosition: null,
					maxSubtitleCharsPerLine: null,
				},
			},
		],
	});
	fakes.state.exportJobs.set("job-a", {
		id: "job-a",
		tenantId,
		sourceMediaId: "media-a",
		clipCandidateIds: [],
		format: "csv",
		status: { kind: "failed", reason: "stored failed" },
		fileKey: null,
	});
	return fakes;
};

describe("getClipDashboard", () => {
	it.each([
		{
			name: "a user who may see everything",
			grants: [grantFor("media", ["view"]), grantFor("export", ["view"])],
			expected: {
				proposedClipCandidateCount: 1,
				fixCheckCount: 1,
				failedSourceMediaCount: 1,
				failedExportCount: 1,
			},
		},
		{
			name: "a user who may see only their own media and exports",
			grants: [
				grantFor("media", ["view"], "own"),
				grantFor("export", ["view"], "own"),
			],
			expected: {
				proposedClipCandidateCount: 1,
				fixCheckCount: 1,
				failedSourceMediaCount: 0,
				failedExportCount: 1,
			},
		},
		{
			name: "a user with no view permission",
			grants: [grantFor("user_invitation", ["view"])],
			expected: {
				proposedClipCandidateCount: 0,
				fixCheckCount: 0,
				failedSourceMediaCount: 0,
				failedExportCount: 0,
			},
		},
	])(
		"returns exactly the four counts for $name",
		async ({ grants, expected }) => {
			const fakes = setup();
			const result = await getClipDashboard(fakes, {
				actor: actorWith(grants),
				tenantId,
			});
			expect(result).toEqual({ ok: true, value: expected });
		},
	);
	it("counts only visible failed exports, not processing or completed ones", async () => {
		const fakes = setup();
		const failedJob = fakes.state.exportJobs.get("job-a");
		if (!failedJob)
			throw new Error("Expected the dashboard fixture to include a failed job");
		fakes.state.exportJobs.set("job-processing", {
			...failedJob,
			id: "job-processing",
			status: { kind: "processing" },
		});
		fakes.state.exportJobs.set("job-completed", {
			...failedJob,
			id: "job-completed",
			status: { kind: "completed" },
		});
		const result = await getClipDashboard(fakes, {
			actor: actorWith([
				grantFor("media", ["view"]),
				grantFor("export", ["view"]),
			]),
			tenantId,
		});
		expect(result).toEqual({
			ok: true,
			value: {
				proposedClipCandidateCount: 1,
				fixCheckCount: 1,
				failedSourceMediaCount: 1,
				failedExportCount: 1,
			},
		});
	});
	it("does not count a failed export that holds a candidate from media the viewer may not view, as the export list does not", async () => {
		const fakes = setup();
		fakes.state.candidates.set("candidate-b", {
			...candidateFixture({
				id: "candidate-b",
				sourceMediaId: "media-b",
				status: "proposed",
			}),
			tenantId,
		});
		fakes.state.exportJobs.set("job-mixed", {
			id: "job-mixed",
			tenantId,
			sourceMediaId: "media-a",
			clipCandidateIds: ["candidate-a", "candidate-b"],
			format: "csv",
			status: { kind: "failed", reason: "stored failed" },
			fileKey: null,
		});
		fakes.exportJobs.findCreatedAt = () =>
			Promise.resolve("2026-01-01T00:00:00.000Z");
		const actor = actorWith([
			grantFor("media", ["view"], "own"),
			grantFor("export", ["view"], "own"),
		]);
		const dashboard = await getClipDashboard(fakes, { actor, tenantId });
		const list = await listExports(fakes, { actor, tenantId });
		expect(dashboard).toEqual({
			ok: true,
			value: {
				proposedClipCandidateCount: 1,
				fixCheckCount: 1,
				failedSourceMediaCount: 0,
				failedExportCount: 1,
			},
		});
		expect(list.ok && list.value.map((job) => job.id)).toEqual(["job-a"]);
	});
});
