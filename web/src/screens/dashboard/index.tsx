import { routePaths } from "../../routing/routes";
import {
	DashboardView,
	type DashboardCardView,
} from "./adapter/presentation/DashboardView";
import { useDashboard } from "./adapter/repository/useDashboard";
import { dashboardCards } from "./domain/dashboardCard";
import type { ResourceState } from "../../api/resourceState";
import type { DashboardResponse } from "./domain/api";

export type DashboardScreenProps = {
	tenantId: string;
};

const dashboardFailureMessage = "ダッシュボードを読み込めませんでした。";

export function DashboardScreen({ tenantId }: DashboardScreenProps) {
	const { state, reload } = useDashboard(tenantId);
	const viewState = toViewState(state, tenantId);
	return <DashboardView state={viewState} onRetry={reload} />;
}

/** A response missing a count fails the screen instead of showing a card without a number. */
const toViewState = (
	state: ResourceState<DashboardResponse>,
	tenantId: string,
): ResourceState<ReadonlyArray<DashboardCardView>> => {
	if (state.status !== "loaded") {
		return state.status === "failed"
			? { status: "failed", message: state.message }
			: state;
	}
	try {
		return {
			status: "loaded",
			data: dashboardCards(state.data).map((card) => ({
				...card,
				href: routePaths.tenantSection(tenantId, card.section),
			})),
		};
	} catch (error: unknown) {
		console.error(error);
		return { status: "failed", message: dashboardFailureMessage };
	}
};
