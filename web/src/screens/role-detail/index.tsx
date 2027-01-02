import { useState } from "react";
import { ApiError } from "../../api/apiClient";
import { ForbiddenState } from "../../components/ui/ForbiddenState";
import { navigateTo } from "../../routing/useLocation";
import { routePaths } from "../../routing/routes";
import { canOperate, type SessionState } from "../../session/session";
import { useOrganizations } from "../organizations/adapter/repository/useOrganizations";
import {
	changeRoleScope,
	grantedPermissionsOf,
	hasRoleDraftErrors,
	roleDraftsOf,
	toggleRoleOperation,
	validateRoleDraft,
	type RoleDraftErrors,
	type RolePermissionDraft,
} from "./domain/roleDraft";
import {
	organizationScopeErrorOf,
	roleUpdateBodyOf,
	toggleRoleOrganizationId,
	type OrganizationOption,
} from "./domain/roleOrganizationScope";
import {
	RoleDetailView,
	type RoleEditorView,
} from "./adapter/presentation/RoleDetailView";
import {
	deleteRole,
	saveRole,
	useRoleDetail,
	type RoleDetailResponse,
} from "./adapter/repository/useRoleDetail";

export type RoleDetailScreenProps = {
	tenantId: string;
	roleId: string;
	session: SessionState;
};

const NO_ERRORS: RoleDraftErrors = { name: null, permissions: {} };

const failureMessageOf = (error: unknown, action: string): string =>
	error instanceof ApiError && error.status === 0
		? "通信できませんでした。時間をおいて再度お試しください。"
		: `${action}できませんでした。入力内容を確認して再度お試しください。`;

export function RoleDetailScreen({
	tenantId,
	roleId,
	session,
}: RoleDetailScreenProps) {
	if (!canOperate(session, "role_permission", "view")) {
		return <ForbiddenState title="この画面を見る権限がありません" />;
	}
	return (
		<RoleDetailLoaded tenantId={tenantId} roleId={roleId} session={session} />
	);
}

function RoleDetailLoaded({
	tenantId,
	roleId,
	session,
}: Omit<RoleDetailScreenProps, never>) {
	const { state, reload } = useRoleDetail(tenantId, roleId);
	const organizations = useOrganizations(tenantId);
	const listHref = routePaths.tenantSection(tenantId, "roles");
	if (state.status !== "loaded") {
		return (
			<RoleDetailView listHref={listHref} state={state} onRetry={reload} />
		);
	}
	if (organizations.state.status === "failed") {
		return (
			<RoleDetailView
				listHref={listHref}
				state={{ status: "failed", message: organizations.state.message }}
				onRetry={organizations.reload}
			/>
		);
	}
	return (
		<RoleEditor
			key={state.data.role.id}
			tenantId={tenantId}
			roleId={roleId}
			session={session}
			detail={state.data}
			organizations={
				organizations.state.status === "loaded"
					? organizations.state.data.items
					: []
			}
			listHref={listHref}
			onSaved={reload}
		/>
	);
}

type RoleEditorProps = {
	tenantId: string;
	roleId: string;
	session: SessionState;
	detail: RoleDetailResponse;
	organizations: ReadonlyArray<OrganizationOption>;
	listHref: string;
	onSaved: () => void;
};

function RoleEditor({
	tenantId,
	roleId,
	session,
	detail,
	organizations,
	listHref,
	onSaved,
}: RoleEditorProps) {
	const [name, setName] = useState(detail.role.name);
	const [drafts, setDrafts] = useState<ReadonlyArray<RolePermissionDraft>>(
		roleDraftsOf(detail.permissions),
	);
	const [selectedOrganizationIds, setSelectedOrganizationIds] = useState<
		ReadonlyArray<string>
	>(detail.organizationIds);
	const [organizationErrorMessage, setOrganizationErrorMessage] = useState<
		string | null
	>(null);
	const [errors, setErrors] = useState<RoleDraftErrors>(NO_ERRORS);
	const [isSaving, setIsSaving] = useState(false);
	const [saveErrorMessage, setSaveErrorMessage] = useState<string | null>(null);
	const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
	const [isDeleting, setIsDeleting] = useState(false);
	const [deleteErrorMessage, setDeleteErrorMessage] = useState<string | null>(
		null,
	);

	const isFixed = detail.role.kind !== "custom";
	const canEdit = !isFixed && canOperate(session, "role_permission", "edit");
	const canDelete =
		!isFixed && canOperate(session, "role_permission", "delete");

	const save = () => {
		const nextErrors = validateRoleDraft(name, drafts);
		setErrors(nextErrors);
		if (hasRoleDraftErrors(nextErrors)) {
			return;
		}
		setIsSaving(true);
		setSaveErrorMessage(null);
		setOrganizationErrorMessage(null);
		saveRole(
			tenantId,
			roleId,
			roleUpdateBodyOf(
				name,
				grantedPermissionsOf(drafts),
				selectedOrganizationIds,
			),
		).then(
			() => {
				setIsSaving(false);
				onSaved();
			},
			(error: unknown) => {
				setIsSaving(false);
				const organizationMessage =
					error instanceof ApiError && error.reason !== null
						? organizationScopeErrorOf(error.reason)
						: null;
				if (organizationMessage === null) {
					setSaveErrorMessage(failureMessageOf(error, "保存"));
					return;
				}
				setOrganizationErrorMessage(organizationMessage);
			},
		);
	};

	const confirmDelete = () => {
		setIsDeleting(true);
		setDeleteErrorMessage(null);
		deleteRole(tenantId, roleId).then(
			() => navigateTo(listHref, "replace"),
			(error: unknown) => {
				setIsDeleting(false);
				setDeleteErrorMessage(failureMessageOf(error, "削除"));
			},
		);
	};

	const editor: RoleEditorView = {
		listHref,
		roleName: detail.role.name,
		memberCount: detail.role.memberCount,
		isFixed,
		canEdit,
		canDelete,
		name,
		nameError: errors.name,
		drafts,
		permissionErrors: errors.permissions,
		isSaving,
		saveErrorMessage,
		isConfirmingDelete,
		isDeleting,
		deleteErrorMessage,
		onChangeName: (value) => {
			setName(value);
			setErrors((current) => ({ ...current, name: null }));
		},
		onToggleOperation: (code, operation) =>
			setDrafts((current) => toggleRoleOperation(current, code, operation)),
		onChangeScope: (code, scope) =>
			setDrafts((current) => changeRoleScope(current, code, scope)),
		onSave: save,
		onRequestDelete: () => setIsConfirmingDelete(true),
		onCancelDelete: () => setIsConfirmingDelete(false),
		onConfirmDelete: confirmDelete,
		organizations,
		selectedOrganizationIds,
		organizationErrorMessage,
		onToggleOrganization: (organizationId) => {
			setSelectedOrganizationIds((current) =>
				toggleRoleOrganizationId(current, organizationId),
			);
			setOrganizationErrorMessage(null);
		},
	};
	return (
		<RoleDetailView
			listHref={listHref}
			state={{ status: "loaded", data: editor }}
			onRetry={onSaved}
		/>
	);
}
