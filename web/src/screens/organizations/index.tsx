import { ForbiddenState } from "../../components/ui/ForbiddenState";
import { navigateTo } from "../../routing/useLocation";
import { routePaths } from "../../routing/routes";
import { canOperate, type SessionState } from "../../session/session";
import { OrganizationListView } from "./adapter/presentation/OrganizationListView";
import { useOrganizations } from "./adapter/repository/useOrganizations";

export type OrganizationsScreenProps = {
	tenantId: string;
	session: SessionState;
};

export function OrganizationsScreen({
	tenantId,
	session,
}: OrganizationsScreenProps) {
	if (!canOperate(session, "user_invitation", "view")) {
		return <ForbiddenState title="この画面を見る権限がありません" />;
	}
	return <OrganizationsLoaded tenantId={tenantId} session={session} />;
}

function OrganizationsLoaded({ tenantId, session }: OrganizationsScreenProps) {
	const { state, reload } = useOrganizations(tenantId);
	return (
		<OrganizationListView
			state={
				state.status === "loaded"
					? { status: "loaded", data: state.data.items }
					: state
			}
			canImport={canOperate(session, "user_invitation", "import")}
			onRetry={reload}
			onImport={() =>
				navigateTo(
					routePaths.tenantSection(tenantId, "organizations/imports/new"),
				)
			}
		/>
	);
}
