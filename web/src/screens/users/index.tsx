import { useState } from "react";
import { ApiError } from "../../api/apiClient";
import { ForbiddenState } from "../../components/ui/ForbiddenState";
import { navigateTo } from "../../routing/useLocation";
import { routePaths } from "../../routing/routes";
import { canOperate, type SessionState } from "../../session/session";
import {
	canChangeTenantUser,
	tenantUserChangeBodyOf,
	tenantUserChangeDraftOf,
	tenantUserChangeErrorMessageOf,
	toggleTenantUserOrganizationId,
	toggleTenantUserRoleId,
	type TenantUserChangeDraft,
} from "./domain/tenantUserChange";
import {
	tenantUserListItemsOf,
	type TenantUserApiItem,
	type TenantUserListItem,
} from "./domain/tenantUserListItem";
import { useOrganizations } from "../organizations/adapter/repository/useOrganizations";
import { useRoles } from "../roles/adapter/repository/useRoles";
import {
	TenantUserListView,
	type TenantUserChangeDialogView,
} from "./adapter/presentation/TenantUserListView";
import {
	changeTenantUser,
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

type ChangeDialogState = {
	target: TenantUserApiItem;
	draft: TenantUserChangeDraft;
	errorMessage: string | null;
	isSaving: boolean;
};

const changeFailureMessage = (error: unknown): string =>
	tenantUserChangeErrorMessageOf(
		error instanceof ApiError ? (error.reason ?? "") : "",
	);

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
	const [changeDialog, setChangeDialog] = useState<ChangeDialogState | null>(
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

	const requestChange = (user: TenantUserListItem) => {
		if (state.status !== "loaded") {
			return;
		}
		const target = state.data.items.find((item) => item.id === user.id);
		if (target === undefined) {
			return;
		}
		setActionErrorMessage(null);
		setChangeDialog({
			target,
			draft: tenantUserChangeDraftOf(target),
			errorMessage: null,
			isSaving: false,
		});
	};

	const saveChange = () => {
		if (changeDialog === null) {
			return;
		}
		setChangeDialog({ ...changeDialog, isSaving: true, errorMessage: null });
		changeTenantUser(
			tenantId,
			changeDialog.target.id,
			tenantUserChangeBodyOf(changeDialog.draft),
		).then(
			() => {
				setChangeDialog(null);
				reload();
			},
			(error: unknown) =>
				setChangeDialog((current) =>
					current === null
						? null
						: {
								...current,
								isSaving: false,
								errorMessage: changeFailureMessage(error),
							},
				),
		);
	};

	const changeDialogView: TenantUserChangeDialogView | null =
		changeDialog === null
			? null
			: {
					userName: changeDialog.target.name,
					userEmail: changeDialog.target.email,
					organizationOptions:
						organizations.state.status === "loaded"
							? organizations.state.data.items.map((item) => ({
									id: item.id,
									name: item.name,
								}))
							: [],
					roleOptions:
						roles.state.status === "loaded"
							? roles.state.data.items.map((item) => ({
									id: item.id,
									name: item.name,
								}))
							: [],
					selectedOrganizationIds: changeDialog.draft.organizationIds,
					selectedRoleIds: changeDialog.draft.roleIds,
					errorMessage: changeDialog.errorMessage,
					isSaving: changeDialog.isSaving,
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
			currentUserEmail={session.user.email}
			canChange={canChangeTenantUser(session)}
			suspendTarget={suspendTarget}
			isSuspending={isSuspending}
			actionErrorMessage={actionErrorMessage}
			changeDialog={changeDialogView}
			onRetry={reload}
			onImport={() =>
				navigateTo(routePaths.tenantSection(tenantId, "users/imports/new"))
			}
			onOpenOrganizations={() =>
				navigateTo(routePaths.tenantSection(tenantId, "organizations"))
			}
			onInvite={() =>
				navigateTo(routePaths.tenantSection(tenantId, "invitations"))
			}
			onRequestSuspend={setSuspendTarget}
			onCancelSuspend={() => setSuspendTarget(null)}
			onConfirmSuspend={confirmSuspend}
			onRequestChange={requestChange}
			onCancelChange={() => setChangeDialog(null)}
			onToggleChangeOrganization={(organizationId) =>
				setChangeDialog((current) =>
					current === null
						? null
						: {
								...current,
								draft: {
									...current.draft,
									organizationIds: toggleTenantUserOrganizationId(
										current.draft.organizationIds,
										organizationId,
									),
								},
							},
				)
			}
			onToggleChangeRole={(roleId) =>
				setChangeDialog((current) =>
					current === null
						? null
						: {
								...current,
								draft: {
									...current.draft,
									roleIds: toggleTenantUserRoleId(
										current.draft.roleIds,
										roleId,
									),
								},
							},
				)
			}
			onSaveChange={saveChange}
		/>
	);
}
