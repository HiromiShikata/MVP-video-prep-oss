import { useState } from "react";
import { ApiError } from "../../api/apiClient";
import { ForbiddenState } from "../../components/ui/ForbiddenState";
import { canOperate, type SessionState } from "../../session/session";
import {
	hasTenantSettingsErrors,
	NO_TENANT_SETTINGS_ERRORS,
	tenantSettingsInputOf,
	validateTenantSettingsInput,
	type TenantSettingsErrors,
	type TenantSettingsInput,
} from "./domain/tenantSettingsInput";
import { TenantSettingsView } from "./adapter/presentation/TenantSettingsView";
import {
	saveTenantSettings,
	useTenantSettings,
	type TenantSettingsResponse,
} from "./adapter/repository/useTenantSettings";

export type TenantSettingsScreenProps = {
	tenantId: string;
	session: SessionState;
};

const saveFailureMessage = (error: unknown): string =>
	error instanceof ApiError && error.status === 0
		? "通信できませんでした。時間をおいて再度お試しください。"
		: "保存できませんでした。入力内容を確認して再度お試しください。";

export function TenantSettingsScreen({
	tenantId,
	session,
}: TenantSettingsScreenProps) {
	if (!canOperate(session, "tenant_setting", "view")) {
		return <ForbiddenState title="この画面を見る権限がありません" />;
	}
	return (
		<TenantSettingsLoaded
			tenantId={tenantId}
			canEdit={canOperate(session, "tenant_setting", "edit")}
		/>
	);
}

function TenantSettingsLoaded({
	tenantId,
	canEdit,
}: {
	tenantId: string;
	canEdit: boolean;
}) {
	const { state, reload } = useTenantSettings(tenantId);
	if (state.status !== "loaded") {
		return <TenantSettingsView state={state} onRetry={reload} />;
	}
	return (
		<TenantSettingsForm
			key={state.data.tenant.id}
			tenantId={tenantId}
			canEdit={canEdit}
			saved={state.data}
			onSaved={reload}
		/>
	);
}

function TenantSettingsForm({
	tenantId,
	canEdit,
	saved,
	onSaved,
}: {
	tenantId: string;
	canEdit: boolean;
	saved: TenantSettingsResponse;
	onSaved: () => void;
}) {
	const [input, setInput] = useState<TenantSettingsInput>(
		tenantSettingsInputOf(saved.tenant),
	);
	const [errors, setErrors] = useState<TenantSettingsErrors>(
		NO_TENANT_SETTINGS_ERRORS,
	);
	const [isSaving, setIsSaving] = useState(false);
	const [saveErrorMessage, setSaveErrorMessage] = useState<string | null>(null);
	const [savedMessage, setSavedMessage] = useState<string | null>(null);

	const save = () => {
		const nextErrors = validateTenantSettingsInput(input);
		setErrors(nextErrors);
		if (hasTenantSettingsErrors(nextErrors)) {
			return;
		}
		setIsSaving(true);
		setSaveErrorMessage(null);
		setSavedMessage(null);
		saveTenantSettings(tenantId, input).then(
			() => {
				setIsSaving(false);
				setSavedMessage("保存しました。");
				onSaved();
			},
			(error: unknown) => {
				setIsSaving(false);
				setSaveErrorMessage(saveFailureMessage(error));
			},
		);
	};

	return (
		<TenantSettingsView
			state={{
				status: "loaded",
				data: {
					input,
					errors,
					canEdit,
					isSaving,
					saveErrorMessage,
					savedMessage,
					onChangeName: (value) => {
						setInput((current) => ({ ...current, name: value }));
						setErrors((current) => ({ ...current, name: null }));
					},
					onChangeRetention: (value) => {
						setInput((current) => ({
							...current,
							sourceMediaRetentionDays: value,
						}));
						setErrors((current) => ({
							...current,
							sourceMediaRetentionDays: null,
						}));
					},
					onSave: save,
				},
			}}
			onRetry={onSaved}
		/>
	);
}
