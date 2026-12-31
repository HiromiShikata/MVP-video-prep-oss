import { describe, expect, it } from "vitest";
import { dashboardCards } from "./dashboardCard";

describe("dashboardCards", () => {
	it.each<{
		name: string;
		counts: Parameters<typeof dashboardCards>[0];
		expected: ReadonlyArray<{ key: string; count: number; section: string }>;
	}>([
		{
			name: "maps each count to its card and list in display order",
			counts: {
				proposedClipCandidateCount: 3,
				fixCheckCount: 2,
				waitingExportCount: 1,
				expiredInvitationCount: 0,
			},
			expected: [
				{ key: "clipCandidates", count: 3, section: "source-media" },
				{ key: "fixChecks", count: 2, section: "style-guides" },
				{ key: "exports", count: 1, section: "exports" },
				{ key: "invitations", count: 0, section: "invitations" },
			],
		},
		{
			name: "zero counts stay on their cards",
			counts: {
				proposedClipCandidateCount: 0,
				fixCheckCount: 0,
				waitingExportCount: 0,
				expiredInvitationCount: 0,
			},
			expected: [
				{ key: "clipCandidates", count: 0, section: "source-media" },
				{ key: "fixChecks", count: 0, section: "style-guides" },
				{ key: "exports", count: 0, section: "exports" },
				{ key: "invitations", count: 0, section: "invitations" },
			],
		},
	])("$name", ({ counts, expected }) => {
		const cards = dashboardCards(counts);
		expect(
			cards.map((card) => ({
				key: card.key,
				count: card.count,
				section: card.section,
			})),
		).toEqual(expected);
	});
});
