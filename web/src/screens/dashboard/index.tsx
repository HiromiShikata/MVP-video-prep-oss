import { routePaths } from "../../routing/routes";
import {
	DashboardView,
	type DashboardCardView,
} from "./adapter/presentation/DashboardView";
import { useDashboard } from "./adapter/repository/useDashboard";
import { dashboardCards } from "./domain/dashboardCard";
import type { ResourceState } from "../../api/resourceState";

export type DashboardScreenProps = {
	tenantId: string;
};

export function DashboardScreen({ tenantId }: DashboardScreenProps) {
	const { state, reload } = useDashboard(tenantId);
	const viewState: ResourceState<ReadonlyArray<DashboardCardView>> =
		state.status === "loaded"
			? {
					status: "loaded",
					data: dashboardCards(state.data).map((card) => ({
						...card,
						href: routePaths.tenantSection(tenantId, card.section),
					})),
				}
			: state;
	return <DashboardView state={viewState} onRetry={reload} />;
}
