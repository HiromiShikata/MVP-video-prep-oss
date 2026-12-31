import type { DashboardResponse } from "./api";

export type DashboardCardKey =
	"clipCandidates" | "fixChecks" | "exports" | "invitations";

export type DashboardCard = {
	key: DashboardCardKey;
	title: string;
	count: number;
	/** The name of the list the count leads to, shown as the card's link. */
	linkLabel: string;
	/** The tenant section the card's link opens. */
	section: string;
};

/** The four cards in their display order, each with its count. */
export const dashboardCards = (
	counts: DashboardResponse,
): ReadonlyArray<DashboardCard> => [
	{
		key: "clipCandidates",
		title: "確認待ちの候補",
		count: counts.proposedClipCandidateCount,
		linkLabel: "素材",
		section: "source-media",
	},
	{
		key: "fixChecks",
		title: "照合で直す項目",
		count: counts.fixCheckCount,
		linkLabel: "制作基準",
		section: "style-guides",
	},
	{
		key: "exports",
		title: "書き出しの待ち",
		count: counts.waitingExportCount,
		linkLabel: "書き出し",
		section: "exports",
	},
	{
		key: "invitations",
		title: "期限切れの招待",
		count: counts.expiredInvitationCount,
		linkLabel: "招待",
		section: "invitations",
	},
];
