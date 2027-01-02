import { useState } from "react";
import { ApiError } from "../../api/apiClient";
import { ForbiddenState } from "../../components/ui/ForbiddenState";
import { navigateTo } from "../../routing/useLocation";
import { routePaths } from "../../routing/routes";
import { canOperate, type SessionState } from "../../session/session";
import {
	canEditOrganizationName,
	organizationNameBodyOf,
	organizationNameErrorOf,
	organizationSaveErrorMessageOf,
} from "./domain/organizationForm";
import type { OrganizationListItem } from "./domain/organizationListItem";
import {
	OrganizationListView,
	type OrganizationNameDialog,
} from "./adapter/presentation/OrganizationListView";
import {
	createOrganization,
	renameOrganization,
} from "./adapter/repository/organizationWrites";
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

const saveFailureMessage = (error: unknown): string =>
	organizationSaveErrorMessageOf(
		error instanceof ApiError ? (error.reason ?? "") : "",
	);

function OrganizationsLoaded({ tenantId, session }: OrganizationsScreenProps) {
	const { state, reload } = useOrganizations(tenantId);
	const [nameDialog, setNameDialog] = useState<OrganizationNameDialog | null>(
		null,
	);
	const [nameDraft, setNameDraft] = useState("");
	const [nameErrorMessage, setNameErrorMessage] = useState<string | null>(null);
	const [isSaving, setIsSaving] = useState(false);

	const closeNameDialog = () => {
		setNameDialog(null);
		setNameErrorMessage(null);
	};
	const requestCreate = () => {
		setNameDraft("");
		setNameErrorMessage(null);
		setNameDialog({ mode: "create" });
	};
	const requestRename = (organization: OrganizationListItem) => {
		setNameDraft(organization.name);
		setNameErrorMessage(null);
		setNameDialog({ mode: "rename", organization });
	};
	const saveName = () => {
		if (nameDialog === null) {
			return;
		}
		const validation = organizationNameErrorOf(nameDraft);
		if (validation !== null) {
			setNameErrorMessage(validation);
			return;
		}
		const body = organizationNameBodyOf(nameDraft);
		setIsSaving(true);
		const request =
			nameDialog.mode === "create"
				? createOrganization(tenantId, body)
				: renameOrganization(tenantId, nameDialog.organization.id, body);
		request.then(
			() => {
				setIsSaving(false);
				closeNameDialog();
				reload();
			},
			(error: unknown) => {
				setIsSaving(false);
				setNameErrorMessage(saveFailureMessage(error));
			},
		);
	};

	return (
		<OrganizationListView
			state={
				state.status === "loaded"
					? { status: "loaded", data: state.data.items }
					: state
			}
			canImport={canOperate(session, "user_invitation", "import")}
			canEdit={canEditOrganizationName(session)}
			nameDialog={nameDialog}
			nameDraft={nameDraft}
			nameErrorMessage={nameErrorMessage}
			isSaving={isSaving}
			onRetry={reload}
			onImport={() =>
				navigateTo(
					routePaths.tenantSection(tenantId, "organizations/imports/new"),
				)
			}
			onRequestCreate={requestCreate}
			onRequestRename={requestRename}
			onChangeName={(name) => {
				setNameDraft(name);
				setNameErrorMessage(null);
			}}
			onCancelName={closeNameDialog}
			onSaveName={saveName}
		/>
	);
}
