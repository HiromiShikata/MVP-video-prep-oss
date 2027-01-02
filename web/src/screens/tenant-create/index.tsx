import { useState } from "react";
import { ApiError } from "../../api/apiClient";
import { formatLocalDateTime } from "../../format/date";
import { navigateTo } from "../../routing/useLocation";
import { routePaths } from "../../routing/routes";
import {
	DEFAULT_SOURCE_MEDIA_RETENTION_DAYS,
	hasTenantCreateErrors,
	validateTenantCreateInput,
	type TenantCreateErrors,
	type TenantCreateInput,
} from "./domain/tenantCreateInput";
import {
	TenantCreateView,
	type CreatedTenantView,
	type TenantCreateStage,
} from "./adapter/presentation/TenantCreateView";
import { useTenantCreate } from "./adapter/repository/useTenantCreate";

const NO_ERRORS: TenantCreateErrors = {
	name: null,
	ownerEmail: null,
	sourceMediaRetentionDays: null,
};

const createFailureMessage = (error: unknown): string =>
	error instanceof ApiError && error.status === 0
		? "通信できませんでした。時間をおいて再度お試しください。"
		: "テナントを作成できませんでした。入力内容を確認して再度お試しください。";

export function TenantCreateScreen() {
	const { createTenant } = useTenantCreate();
	const [stage, setStage] = useState<TenantCreateStage>("input");
	const [input, setInput] = useState<TenantCreateInput>({
		name: "",
		ownerEmail: "",
		sourceMediaRetentionDays: DEFAULT_SOURCE_MEDIA_RETENTION_DAYS,
	});
	const [errors, setErrors] = useState<TenantCreateErrors>(NO_ERRORS);
	const [isCreating, setIsCreating] = useState(false);
	const [createErrorMessage, setCreateErrorMessage] = useState<string | null>(
		null,
	);
	const [created, setCreated] = useState<CreatedTenantView | null>(null);

	const review = () => {
		const nextErrors = validateTenantCreateInput(input);
		setErrors(nextErrors);
		if (!hasTenantCreateErrors(nextErrors)) {
			setStage("confirm");
		}
	};

	const create = () => {
		setIsCreating(true);
		setCreateErrorMessage(null);
		createTenant(input).then(
			(result) => {
				setIsCreating(false);
				setCreated({
					tenantId: result.tenant.id,
					tenantName: result.tenant.name,
					ownerEmail: result.ownerInvitation.email,
					inviteUrl: result.ownerInvitation.acceptUrl,
					expiresLabel: formatLocalDateTime(result.ownerInvitation.expiresAt),
				});
				setStage("created");
			},
			(error: unknown) => {
				setIsCreating(false);
				setCreateErrorMessage(createFailureMessage(error));
			},
		);
	};

	const copyLink = () => {
		if (created !== null) {
			void navigator.clipboard?.writeText(created.inviteUrl);
		}
	};

	return (
		<TenantCreateView
			stage={stage}
			input={input}
			errors={errors}
			onChangeName={(name) => setInput((current) => ({ ...current, name }))}
			onChangeOwnerEmail={(ownerEmail) =>
				setInput((current) => ({ ...current, ownerEmail }))
			}
			onChangeSourceMediaRetentionDays={(sourceMediaRetentionDays) =>
				setInput((current) => ({ ...current, sourceMediaRetentionDays }))
			}
			onReview={review}
			onBack={() => setStage("input")}
			onCreate={create}
			isCreating={isCreating}
			createErrorMessage={createErrorMessage}
			created={created}
			onCopyLink={copyLink}
			onOpenTenant={() => {
				if (created !== null) {
					navigateTo(routePaths.tenantDashboard(created.tenantId));
				}
			}}
		/>
	);
}
