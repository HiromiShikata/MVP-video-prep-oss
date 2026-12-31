import { navigateTo } from "../../routing/useLocation";
import { routePaths } from "../../routing/routes";
import { TenantListView } from "./adapter/presentation/TenantListView";
import { useTenantList } from "./adapter/repository/useTenantList";

export function TenantsScreen() {
	const { state, reload } = useTenantList();
	return (
		<TenantListView
			state={
				state.status === "loaded"
					? { status: "loaded", data: state.data.items }
					: state
			}
			onRetry={reload}
			onCreate={() => navigateTo(routePaths.tenantCreate())}
			onOpenTenant={(tenantId) =>
				navigateTo(routePaths.tenantDashboard(tenantId))
			}
		/>
	);
}
