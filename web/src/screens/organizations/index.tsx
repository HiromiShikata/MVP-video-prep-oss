import { useState } from "react";
import { ApiError } from "../../api/apiClient";
import type { ResourceState } from "../../api/resourceState";
import {
	useOrganizationRecords,
	useTenantUserRecords,
} from "../../api/tenantRecords";
import { ForbiddenState } from "../../components/ui/ForbiddenState";
import { navigateTo } from "../../routing/useLocation";
import { routePaths } from "../../routing/routes";
import { canOperate, type SessionState } from "../../session/session";
import {
	OrganizationListView,
	type OrganizationNameDialogView,
} from "./adapter/presentation/OrganizationListView";
import {
	createOrganization,
	updateOrganization,
} from "./adapter/repository/useOrganizations";
import {
	organizationListItemsOf,
	organizationNameError,
	type OrganizationListItem,
} from "./domain/organizationListItem";

export type OrganizationsScreenProps = {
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
	if (error.code === "name_duplicated") {
		return "同じ名前の組織があります。別の名前を入力してください。";
	}
	return fallback;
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
	const organizations = useOrganizationRecords(tenantId);
	const users = useTenantUserRecords(tenantId);
	const [nameDialog, setNameDialog] =
		useState<OrganizationNameDialogView | null>(null);
	const [suspendTarget, setSuspendTarget] =
		useState<OrganizationListItem | null>(null);
	const [isSuspending, setIsSuspending] = useState(false);
	const [actionErrorMessage, setActionErrorMessage] = useState<string | null>(
		null,
	);
	const canManage = canOperate(session, "user_invitation", "import");
	const canSuspend = canOperate(session, "user_invitation", "suspend");

	// Members that cannot be read leave the count empty instead of failing the list.
	const state: ResourceState<ReadonlyArray<OrganizationListItem>> =
		organizations.state.status === "loaded"
			? {
					status: "loaded",
					data: organizationListItemsOf(
						organizations.state.data.items,
						users.state.status === "loaded" ? users.state.data.items : null,
					),
				}
			: organizations.state.status === "loading"
				? { status: "loading" }
				: { status: "failed", message: organizations.state.message };

	const reload = () => {
		organizations.reload();
		users.reload();
	};

	const runChange = (
		change: () => Promise<unknown>,
		fallback: string,
		onFailure: (message: string) => void,
	) => {
		change().then(
			() => {
				setNameDialog(null);
				setSuspendTarget(null);
				setIsSuspending(false);
				organizations.reload();
			},
			(error: unknown) => onFailure(failureMessageOf(error, fallback)),
		);
	};

	const confirmNameDialog = () => {
		if (nameDialog === null) {
			return;
		}
		const error = organizationNameError(nameDialog.name);
		if (error !== null) {
			setNameDialog({ ...nameDialog, errorMessage: error });
			return;
		}
		const name = nameDialog.name.trim();
		setNameDialog({ ...nameDialog, isSaving: true, errorMessage: null });
		const fallback = "保存できませんでした。時間をおいて再度お試しください。";
		const onFailure = (message: string) =>
			setNameDialog((current) =>
				current === null
					? current
					: { ...current, isSaving: false, errorMessage: message },
			);
		if (nameDialog.mode === "create") {
			runChange(() => createOrganization(tenantId, name), fallback, onFailure);
			return;
		}
		const target = nameDialog.target;
		if (target === null) {
			return;
		}
		runChange(
			() => updateOrganization(tenantId, target.id, { name }),
			fallback,
			onFailure,
		);
	};

	const confirmSuspend = () => {
		if (suspendTarget === null) {
			return;
		}
		setIsSuspending(true);
		setActionErrorMessage(null);
		runChange(
			() =>
				updateOrganization(tenantId, suspendTarget.id, { status: "suspended" }),
			"停止できませんでした。時間をおいて再度お試しください。",
			(message) => {
				setIsSuspending(false);
				setSuspendTarget(null);
				setActionErrorMessage(message);
			},
		);
	};

	const activate = (organization: OrganizationListItem) => {
		setActionErrorMessage(null);
		runChange(
			() => updateOrganization(tenantId, organization.id, { status: "active" }),
			"有効にできませんでした。時間をおいて再度お試しください。",
			setActionErrorMessage,
		);
	};

	return (
		<OrganizationListView
			state={state}
			canImport={canOperate(session, "user_invitation", "import")}
			canManage={canManage}
			canSuspend={canSuspend}
			nameDialog={nameDialog}
			suspendTarget={suspendTarget}
			isSuspending={isSuspending}
			actionErrorMessage={actionErrorMessage}
			onRetry={reload}
			onImport={() =>
				navigateTo(
					routePaths.tenantSection(tenantId, "organizations/imports/new"),
				)
			}
			onRequestCreate={() =>
				setNameDialog({
					mode: "create",
					target: null,
					name: "",
					isSaving: false,
					errorMessage: null,
				})
			}
			onRequestRename={(organization) =>
				setNameDialog({
					mode: "rename",
					target: organization,
					name: organization.name,
					isSaving: false,
					errorMessage: null,
				})
			}
			onRequestSuspend={(organization) => setSuspendTarget(organization)}
			onActivate={activate}
			onChangeNameDialog={(name) =>
				setNameDialog((current) =>
					current === null ? current : { ...current, name, errorMessage: null },
				)
			}
			onCancelNameDialog={() => setNameDialog(null)}
			onConfirmNameDialog={confirmNameDialog}
			onCancelSuspend={() => setSuspendTarget(null)}
			onConfirmSuspend={confirmSuspend}
		/>
	);
}
