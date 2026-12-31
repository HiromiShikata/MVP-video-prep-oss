import type { DashboardResponse } from "./api";

export type DashboardCardsInput = DashboardResponse;

export type DashboardCardKey =
	"clipCandidates" | "fixChecks" | "failedSourceMedia" | "failedExports";

export type DashboardCard = {
	key: DashboardCardKey;
	title: string;
	count: number;
	/** The name of the list the count leads to, shown as the card's link. */
	linkLabel: string;
	/** The tenant section the card's link opens. */
	section: string;
};

const countFields: ReadonlyArray<keyof DashboardCardsInput> = [
	"proposedClipCandidateCount",
	"fixCheckCount",
	"failedSourceMediaCount",
	"failedExportCount",
];

/**
 * Reads each count, failing on a missing or malformed field so that a card
 * never shows an empty or guessed number.
 */
const readCount = (
	counts: DashboardCardsInput,
	field: keyof DashboardCardsInput,
): number => {
	const value: unknown = counts[field];
	if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
		throw new Error(
			`The dashboard count ${field} is missing or not a whole number`,
		);
	}
	return value;
};

/** The four cards in their display order, each with its count. */
export const dashboardCards = (
	counts: DashboardCardsInput,
): ReadonlyArray<DashboardCard> => {
	const read = Object.fromEntries(
		countFields.map((field) => [field, readCount(counts, field)]),
	) as DashboardCardsInput;
	return [
		{
			key: "clipCandidates",
			title: "確認待ちの候補",
			count: read.proposedClipCandidateCount,
			linkLabel: "素材",
			section: "source-media",
		},
		{
			key: "fixChecks",
			title: "直す項目",
			count: read.fixCheckCount,
			linkLabel: "素材",
			section: "source-media",
		},
		{
			key: "failedSourceMedia",
			title: "失敗した素材",
			count: read.failedSourceMediaCount,
			linkLabel: "素材",
			section: "source-media",
		},
		{
			key: "failedExports",
			title: "失敗した書き出し",
			count: read.failedExportCount,
			linkLabel: "書き出し",
			section: "exports",
		},
	];
};
