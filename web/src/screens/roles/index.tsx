import { useState } from "react";
import { ApiError } from "../../api/apiClient";
import { ForbiddenState } from "../../components/ui/ForbiddenState";
import { navigateTo } from "../../routing/useLocation";
import { routePaths } from "../../routing/routes";
import { canOperate, type SessionState } from "../../session/session";
import { validateRoleName } from "./domain/roleListItem";
import { RoleListView } from "./adapter/presentation/RoleListView";
import { createRole, useRoles } from "./adapter/repository/useRoles";

export type RolesScreenProps = {
	tenantId: string;
	session: SessionState;
};

const createFailureMessage = (error: unknown): string =>
	error instanceof ApiError && error.status === 0
		? "通信できませんでした。時間をおいて再度お試しください。"
		: "ロールを作成できませんでした。入力内容を確認して再度お試しください。";

export function RolesScreen({ tenantId, session }: RolesScreenProps) {
	if (!canOperate(session, "role_permission", "view")) {
		return <ForbiddenState title="この画面を見る権限がありません" />;
	}
	return <RolesLoaded tenantId={tenantId} session={session} />;
}

function RolesLoaded({ tenantId, session }: RolesScreenProps) {
	const { state, reload } = useRoles(tenantId);
	const [isCreateOpen, setIsCreateOpen] = useState(false);
	const [name, setName] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [isSaving, setIsSaving] = useState(false);
	const [saveErrorMessage, setSaveErrorMessage] = useState<string | null>(null);

	const save = () => {
		const nameError = validateRoleName(name);
		setError(nameError);
		if (nameError !== null) {
			return;
		}
		setIsSaving(true);
		setSaveErrorMessage(null);
		createRole(tenantId, name).then(
			(response) => {
				setIsSaving(false);
				navigateTo(
					routePaths.tenantSection(tenantId, `roles/${response.role.id}`),
				);
			},
			(failure: unknown) => {
				setIsSaving(false);
				setSaveErrorMessage(createFailureMessage(failure));
			},
		);
	};

	return (
		<RoleListView
			state={
				state.status === "loaded"
					? { status: "loaded", data: state.data.items }
					: state
			}
			canCreate={canOperate(session, "role_permission", "create")}
			create={{
				isOpen: isCreateOpen,
				name,
				error,
				isSaving,
				saveErrorMessage,
				onChangeName: (value) => {
					setName(value);
					setError(null);
				},
				onSave: save,
				onClose: () => setIsCreateOpen(false),
			}}
			onRetry={reload}
			onOpenCreate={() => {
				setName("");
				setError(null);
				setSaveErrorMessage(null);
				setIsCreateOpen(true);
			}}
			onOpenRole={(roleId) =>
				navigateTo(routePaths.tenantSection(tenantId, `roles/${roleId}`))
			}
		/>
	);
}
