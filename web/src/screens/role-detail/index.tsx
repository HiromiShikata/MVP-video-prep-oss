import { useState } from "react";
import { ApiError } from "../../api/apiClient";
import type { ResourceState } from "../../api/resourceState";
import {
	useOrganizationRecords,
	useRoleRecords,
	useTenantUserRecords,
	type RoleRecord,
} from "../../api/tenantRecords";
import { ForbiddenState } from "../../components/ui/ForbiddenState";
import { toggleSelectedId } from "../../format/selection";
import { navigateTo } from "../../routing/useLocation";
import { routePaths } from "../../routing/routes";
import { canOperate, type SessionState } from "../../session/session";
import { roleListItemsOf } from "../roles/domain/roleListItem";
import {
	changeRoleScope,
	grantedPermissionsOf,
	grantedPermissionsOfRecords,
	hasRoleDraftErrors,
	needsOrganizationChoice,
	roleDraftsOf,
	toggleRoleOperation,
	validateRoleDraft,
	type RoleDraftErrors,
	type RolePermissionDraft,
} from "./domain/roleDraft";
import {
	RoleDetailView,
	type RoleEditorView,
} from "./adapter/presentation/RoleDetailView";
import { deleteRole, saveRole } from "./adapter/repository/useRoleDetail";

export type RoleDetailScreenProps = {
	tenantId: string;
	roleId: string;
	session: SessionState;
};

const NO_ERRORS: RoleDraftErrors = { name: null, permissions: {} };

/** The messages for the error codes the API answers for a role change. */
const failureMessageOf = (error: unknown, action: string): string => {
	if (!(error instanceof ApiError)) {
		return `${action}できませんでした。入力内容を確認して再度お試しください。`;
	}
	if (error.status === 0) {
		return "通信できませんでした。時間をおいて再度お試しください。";
	}
	if (error.code === "fixed_role") {
		return "固定のロールは変更も削除もできません。";
	}
	if (error.code === "role_in_use") {
		return "このロールを持つユーザーがいるため、削除できません。";
	}
	if (error.code === "name_duplicated") {
		return "同じ名前のロールがあります。別の名前を入力してください。";
	}
	if (error.code === "permission_denied") {
		return "この操作をする権限がありません。";
	}
	return `${action}できませんでした。入力内容を確認して再度お試しください。`;
};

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
}: RoleDetailScreenProps) {
	const roles = useRoleRecords(tenantId);
	const users = useTenantUserRecords(tenantId);
	const organizations = useOrganizationRecords(tenantId);
	const listHref = routePaths.tenantSection(tenantId, "roles");
	const reload = () => {
		roles.reload();
		users.reload();
		organizations.reload();
	};

	const state: ResourceState<RoleRecord> =
		roles.state.status === "loaded"
			? roles.state.data.items.find((role) => role.id === roleId) === undefined
				? { status: "failed", message: "ロールが見つかりません。" }
				: {
						status: "loaded",
						data: roles.state.data.items.find(
							(role) => role.id === roleId,
						) as RoleRecord,
					}
			: roles.state.status === "loading"
				? { status: "loading" }
				: { status: "failed", message: roles.state.message };

	if (state.status !== "loaded") {
		return (
			<RoleDetailView listHref={listHref} state={state} onRetry={reload} />
		);
	}
	return (
		<RoleEditor
			key={state.data.id}
			tenantId={tenantId}
			session={session}
			role={state.data}
			memberCount={
				roleListItemsOf(
					[state.data],
					users.state.status === "loaded" ? users.state.data.items : null,
				)[0]?.memberCount ?? null
			}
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
	session: SessionState;
	role: RoleRecord;
	memberCount: number | null;
	organizations: ReadonlyArray<{ id: string; name: string }>;
	listHref: string;
	onSaved: () => void;
};

function RoleEditor({
	tenantId,
	session,
	role,
	memberCount,
	organizations,
	listHref,
	onSaved,
}: RoleEditorProps) {
	const roleId = role.id;
	const [name, setName] = useState(role.name);
	const [drafts, setDrafts] = useState<ReadonlyArray<RolePermissionDraft>>(
		roleDraftsOf(grantedPermissionsOfRecords(role.permissions)),
	);
	const [organizationIds, setOrganizationIds] = useState<ReadonlyArray<string>>(
		role.organizationIds,
	);
	const [errors, setErrors] = useState<RoleDraftErrors>(NO_ERRORS);
	const [isSaving, setIsSaving] = useState(false);
	const [saveErrorMessage, setSaveErrorMessage] = useState<string | null>(null);
	const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
	const [isDeleting, setIsDeleting] = useState(false);
	const [deleteErrorMessage, setDeleteErrorMessage] = useState<string | null>(
		null,
	);

	const isFixed = role.kind !== "custom";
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
		saveRole(tenantId, roleId, {
			name,
			permissions: grantedPermissionsOf(drafts),
			organizationIds,
		}).then(
			() => {
				setIsSaving(false);
				onSaved();
			},
			(error: unknown) => {
				setIsSaving(false);
				setSaveErrorMessage(failureMessageOf(error, "保存"));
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
		roleName: role.name,
		memberCount,
		isFixed,
		canEdit,
		canDelete,
		name,
		nameError: errors.name,
		drafts,
		organizationPicker: needsOrganizationChoice(drafts)
			? { organizations, selectedIds: organizationIds }
			: null,
		onToggleOrganization: (organizationId) =>
			setOrganizationIds((current) =>
				toggleSelectedId(current, organizationId),
			),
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
	};
	return (
		<RoleDetailView
			listHref={listHref}
			state={{ status: "loaded", data: editor }}
			onRetry={onSaved}
		/>
	);
}
