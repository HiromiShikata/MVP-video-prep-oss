import { useState } from "react";
import { ApiError } from "../../api/apiClient";
import { ForbiddenState } from "../../components/ui/ForbiddenState";
import { navigateTo } from "../../routing/useLocation";
import { routePaths } from "../../routing/routes";
import { canOperate, type SessionState } from "../../session/session";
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
	const listHref = routePaths.tenantSection(tenantId, "roles");
	if (state.status !== "loaded") {
		return (
			<RoleDetailView listHref={listHref} state={state} onRetry={reload} />
		);
	}
	return (
		<RoleEditor
			key={state.data.role.id}
			tenantId={tenantId}
			roleId={roleId}
			session={session}
			detail={state.data}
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
	listHref: string;
	onSaved: () => void;
};

function RoleEditor({
	tenantId,
	roleId,
	session,
	detail,
	listHref,
	onSaved,
}: RoleEditorProps) {
	const [name, setName] = useState(detail.role.name);
	const [drafts, setDrafts] = useState<ReadonlyArray<RolePermissionDraft>>(
		roleDraftsOf(detail.permissions),
	);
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
		saveRole(tenantId, roleId, name, grantedPermissionsOf(drafts)).then(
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
	};
	return (
		<RoleDetailView
			listHref={listHref}
			state={{ status: "loaded", data: editor }}
			onRetry={onSaved}
		/>
	);
}
