import { useState } from "react";
import { ForbiddenState } from "../../components/ui/ForbiddenState";
import { navigateTo } from "../../routing/useLocation";
import { routePaths } from "../../routing/routes";
import { canOperate, type SessionState } from "../../session/session";
import { tenantUserListItemsOf } from "./domain/tenantUserListItem";
import type { TenantUserListItem } from "./domain/tenantUserListItem";
import { useOrganizations } from "../organizations/adapter/repository/useOrganizations";
import { useRoles } from "../roles/adapter/repository/useRoles";
import { TenantUserListView } from "./adapter/presentation/TenantUserListView";
import {
	suspendTenantUser,
	useTenantUsers,
} from "./adapter/repository/useTenantUsers";

export type UsersScreenProps = {
	tenantId: string;
	session: SessionState;
};

export function UsersScreen({ tenantId, session }: UsersScreenProps) {
	if (!canOperate(session, "user_invitation", "view")) {
		return <ForbiddenState title="この画面を見る権限がありません" />;
	}
	return <UsersLoaded tenantId={tenantId} session={session} />;
}

function UsersLoaded({ tenantId, session }: UsersScreenProps) {
	const { state, reload } = useTenantUsers(tenantId);
	const organizations = useOrganizations(tenantId);
	const roles = useRoles(tenantId);
	const [suspendTarget, setSuspendTarget] = useState<TenantUserListItem | null>(
		null,
	);
	const [isSuspending, setIsSuspending] = useState(false);
	const [actionErrorMessage, setActionErrorMessage] = useState<string | null>(
		null,
	);

	const confirmSuspend = () => {
		if (suspendTarget === null) {
			return;
		}
		setIsSuspending(true);
		setActionErrorMessage(null);
		suspendTenantUser(tenantId, suspendTarget.id).then(
			() => {
				setIsSuspending(false);
				setSuspendTarget(null);
				reload();
			},
			() => {
				setIsSuspending(false);
				setSuspendTarget(null);
				setActionErrorMessage(
					"停止できませんでした。時間をおいて再度お試しください。",
				);
			},
		);
	};

	return (
		<TenantUserListView
			state={
				state.status === "loaded"
					? {
							status: "loaded",
							data: tenantUserListItemsOf(
								state.data.items,
								new Map(
									organizations.state.status === "loaded"
										? organizations.state.data.items.map((item) => [
												item.id,
												item.name,
											])
										: [],
								),
								new Map(
									roles.state.status === "loaded"
										? roles.state.data.items.map((item) => [item.id, item.name])
										: [],
								),
							),
						}
					: state
			}
			canImport={canOperate(session, "user_invitation", "import")}
			canInvite={canOperate(session, "user_invitation", "invite")}
			canSuspend={canOperate(session, "user_invitation", "suspend")}
			suspendTarget={suspendTarget}
			isSuspending={isSuspending}
			actionErrorMessage={actionErrorMessage}
			onRetry={reload}
			onImport={() =>
				navigateTo(routePaths.tenantSection(tenantId, "users/imports/new"))
			}
			onInvite={() =>
				navigateTo(routePaths.tenantSection(tenantId, "invitations"))
			}
			onRequestSuspend={setSuspendTarget}
			onCancelSuspend={() => setSuspendTarget(null)}
			onConfirmSuspend={confirmSuspend}
		/>
	);
}
