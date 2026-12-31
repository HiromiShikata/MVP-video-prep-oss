import { describe, expect, it } from "vitest";
import { dashboardCards, type DashboardCardsInput } from "./dashboardCard";

const counts = (
	overrides: Partial<Record<keyof DashboardCardsInput, unknown>> = {},
): DashboardCardsInput =>
	({
		proposedClipCandidateCount: 3,
		fixCheckCount: 2,
		failedSourceMediaCount: 1,
		failedExportCount: 0,
		...overrides,
	}) as DashboardCardsInput;

describe("dashboardCards", () => {
	it.each<{
		name: string;
		counts: DashboardCardsInput;
		expected: ReadonlyArray<{ key: string; count: number; section: string }>;
	}>([
		{
			name: "maps each count to its card and list in display order",
			counts: counts(),
			expected: [
				{ key: "clipCandidates", count: 3, section: "source-media" },
				{ key: "fixChecks", count: 2, section: "source-media" },
				{ key: "failedSourceMedia", count: 1, section: "source-media" },
				{ key: "failedExports", count: 0, section: "exports" },
			],
		},
		{
			name: "zero counts stay on their cards",
			counts: counts({
				proposedClipCandidateCount: 0,
				fixCheckCount: 0,
				failedSourceMediaCount: 0,
				failedExportCount: 0,
			}),
			expected: [
				{ key: "clipCandidates", count: 0, section: "source-media" },
				{ key: "fixChecks", count: 0, section: "source-media" },
				{ key: "failedSourceMedia", count: 0, section: "source-media" },
				{ key: "failedExports", count: 0, section: "exports" },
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

	it.each<{ name: string; field: keyof DashboardCardsInput }>([
		{
			name: "a missing clip candidate count",
			field: "proposedClipCandidateCount",
		},
		{ name: "a missing fix check count", field: "fixCheckCount" },
		{
			name: "a missing failed source media count",
			field: "failedSourceMediaCount",
		},
		{ name: "a missing failed export count", field: "failedExportCount" },
	])("throws instead of showing an empty card for $name", ({ field }) => {
		const input = counts({ [field]: undefined });
		expect(() => dashboardCards(input)).toThrow(field);
	});

	it.each<{ name: string; value: unknown }>([
		{ name: "a count that is not a number", value: "3" },
		{ name: "a negative count", value: -1 },
		{ name: "a fractional count", value: 1.5 },
	])("throws for $name", ({ value }) => {
		expect(() => dashboardCards(counts({ fixCheckCount: value }))).toThrow(
			"fixCheckCount",
		);
	});
});
