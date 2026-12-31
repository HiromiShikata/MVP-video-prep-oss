import { useState } from "react";
import { ApiError } from "../../api/apiClient";
import { combineResourceStates } from "../../api/combineResourceStates";
import {
	useOrganizationRecords,
	useRoleRecords,
	useTenantUserRecords,
} from "../../api/tenantRecords";
import { ForbiddenState } from "../../components/ui/ForbiddenState";
import { toggleSelectedId } from "../../format/selection";
import { navigateTo } from "../../routing/useLocation";
import { routePaths } from "../../routing/routes";
import { canOperate, type SessionState } from "../../session/session";
import {
	TenantUserListView,
	type TenantUserEditView,
} from "./adapter/presentation/TenantUserListView";
import {
	saveTenantUser,
	suspendTenantUser,
} from "./adapter/repository/useTenantUsers";
import {
	tenantUserEditDraftOf,
	tenantUserListItemsOf,
	type TenantUserEditDraft,
	type TenantUserListItem,
} from "./domain/tenantUserListItem";

export type UsersScreenProps = {
	tenantId: string;
	session: SessionState;
};

const failureMessageOf = (error: unknown, fallback: string): string => {
	if (!(error instanceof ApiError)) {
		return fallback;
	}
	if (error.status === 0) {
		return "通信できませんでした。時間をおいて再度お試しください。";
	}
	if (error.code === "permission_denied") {
		return "この操作をする権限がありません。";
	}
	if (error.code === "last_owner") {
		return "最後の Owner は変更できません。";
	}
	return fallback;
};

export function UsersScreen({ tenantId, session }: UsersScreenProps) {
	if (!canOperate(session, "user_invitation", "view")) {
		return <ForbiddenState title="この画面を見る権限がありません" />;
	}
	return <UsersLoaded tenantId={tenantId} session={session} />;
}

type EditState = {
	target: TenantUserListItem;
	draft: TenantUserEditDraft;
	isSaving: boolean;
	errorMessage: string | null;
};

function UsersLoaded({ tenantId, session }: UsersScreenProps) {
	const users = useTenantUserRecords(tenantId);
	const organizations = useOrganizationRecords(tenantId);
	const roles = useRoleRecords(tenantId);
	const state = combineResourceStates(
		[users.state, organizations.state, roles.state],
		(userList, organizationList, roleList) =>
			tenantUserListItemsOf(
				userList.items,
				organizationList.items,
				roleList.items,
			),
	);
	const reload = () => {
		users.reload();
		organizations.reload();
		roles.reload();
	};
	const [suspendTarget, setSuspendTarget] = useState<TenantUserListItem | null>(
		null,
	);
	const [isSuspending, setIsSuspending] = useState(false);
	const [actionErrorMessage, setActionErrorMessage] = useState<string | null>(
		null,
	);
	const [edit, setEdit] = useState<EditState | null>(null);
	const canEdit = canOperate(session, "user_invitation", "import");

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
				users.reload();
			},
			(error: unknown) => {
				setIsSuspending(false);
				setSuspendTarget(null);
				setActionErrorMessage(
					failureMessageOf(
						error,
						"停止できませんでした。時間をおいて再度お試しください。",
					),
				);
			},
		);
	};

	const confirmEdit = () => {
		if (edit === null) {
			return;
		}
		setEdit({ ...edit, isSaving: true, errorMessage: null });
		saveTenantUser(tenantId, edit.target.id, {
			organizationIds: edit.draft.organizationIds,
			roleIds: edit.draft.roleIds,
		}).then(
			() => {
				setEdit(null);
				users.reload();
			},
			(error: unknown) =>
				setEdit({
					...edit,
					isSaving: false,
					errorMessage: failureMessageOf(
						error,
						"保存できませんでした。入力内容を確認して再度お試しください。",
					),
				}),
		);
	};

	const editView: TenantUserEditView | null =
		edit === null ||
		organizations.state.status !== "loaded" ||
		roles.state.status !== "loaded"
			? null
			: {
					target: edit.target,
					draft: edit.draft,
					organizationOptions: organizations.state.data.items.map((item) => ({
						id: item.id,
						name: item.name,
					})),
					roleOptions: roles.state.data.items.map((item) => ({
						id: item.id,
						name: item.name,
					})),
					isSaving: edit.isSaving,
					errorMessage: edit.errorMessage,
				};

	return (
		<TenantUserListView
			state={state}
			canImport={canOperate(session, "user_invitation", "import")}
			canInvite={canOperate(session, "user_invitation", "invite")}
			canEdit={canEdit}
			canSuspend={canOperate(session, "user_invitation", "suspend")}
			suspendTarget={suspendTarget}
			isSuspending={isSuspending}
			actionErrorMessage={actionErrorMessage}
			edit={editView}
			onRetry={reload}
			onImport={() =>
				navigateTo(routePaths.tenantSection(tenantId, "users/imports/new"))
			}
			onInvite={() =>
				navigateTo(routePaths.tenantSection(tenantId, "invitations"))
			}
			onRequestEdit={(user) =>
				setEdit({
					target: user,
					draft: tenantUserEditDraftOf(user),
					isSaving: false,
					errorMessage: null,
				})
			}
			onCancelEdit={() => setEdit(null)}
			onToggleEditOrganization={(id) =>
				setEdit((current) =>
					current === null
						? current
						: {
								...current,
								draft: {
									...current.draft,
									organizationIds: toggleSelectedId(
										current.draft.organizationIds,
										id,
									),
								},
							},
				)
			}
			onToggleEditRole={(id) =>
				setEdit((current) =>
					current === null
						? current
						: {
								...current,
								draft: {
									...current.draft,
									roleIds: toggleSelectedId(current.draft.roleIds, id),
								},
							},
				)
			}
			onConfirmEdit={confirmEdit}
			onRequestSuspend={setSuspendTarget}
			onCancelSuspend={() => setSuspendTarget(null)}
			onConfirmSuspend={confirmSuspend}
		/>
	);
}
