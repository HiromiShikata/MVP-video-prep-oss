import { describe, expect, it } from "vitest";
import {
	actorWith,
	candidateFixture,
	createClipFakes,
	grantFor,
	mediaFixture,
	tenantId,
} from "../../../../tests/support/clipTestDoubles";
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
		clipCandidateId: null,
		format: "csv",
		status: { kind: "failed", reason: "stored failed" },
		fileKey: null,
		fileName: "failed.srt",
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

	it("counts only visible failed exports separately from waiting or completed exports", async () => {
		const fakes = setup();
		const failedJob = fakes.state.exportJobs.get("job-a");
		if (!failedJob)
			throw new Error("Expected the dashboard fixture to include a failed job");
		fakes.state.exportJobs.set("job-processing", {
			...failedJob,
			id: "job-processing",
			status: { kind: "processing" },
			fileName: "processing.srt",
		});
		fakes.state.exportJobs.set("job-completed", {
			...failedJob,
			id: "job-completed",
			status: { kind: "completed" },
			fileName: "completed.srt",
		});
		const result = await getClipDashboard(
			fakes,
			{
				actor: actorWith([
					grantFor("media", ["view"]),
					grantFor("export", ["view"]),
				]),
				tenantId,
				now: "2026-06-01T00:00:00.000Z",
			},
		);
		expect(result.ok && result.value.failedExportCount).toBe(1);
	});
});
