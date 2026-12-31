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

const invitationsWith = (expired: number) => {
	let asked = 0;
	return {
		get asked() {
			return asked;
		},
		repository: {
			countExpired: async () => {
				asked += 1;
				return expired;
			},
		},
	};
};

const setup = () => {
	const fakes = createClipFakes();
	fakes.state.media.set("media-a", mediaFixture());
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
	});
	return fakes;
};

describe("getClipDashboard", () => {
	it("returns the four screen 04 counts for a user who may see everything", async () => {
		const fakes = setup();
		const invitations = invitationsWith(2);
		const result = await getClipDashboard(
			{ ...fakes, invitations: invitations.repository },
			{
				actor: actorWith([
					grantFor("media", ["view"]),
					grantFor("export", ["view"]),
					grantFor("user_invitation", ["view"]),
				]),
				tenantId,
				now: "2026-06-01T00:00:00.000Z",
			},
		);
		expect(result).toEqual({
			ok: true,
			value: {
				candidatesToConfirm: 1,
				itemsToFix: 1,
				exportsWaitingOrFailed: 1,
				expiredInvitations: 2,
			},
		});
	});

	it("counts only what the actor may see", async () => {
		const fakes = setup();
		const invitations = invitationsWith(2);
		const result = await getClipDashboard(
			{ ...fakes, invitations: invitations.repository },
			{
				actor: actorWith([grantFor("media", ["view"])]),
				tenantId,
				now: "2026-06-01T00:00:00.000Z",
			},
		);
		expect(result).toEqual({
			ok: true,
			value: {
				candidatesToConfirm: 1,
				itemsToFix: 1,
				exportsWaitingOrFailed: 0,
				expiredInvitations: 0,
			},
		});
		expect(invitations.asked).toBe(0);
	});
});
