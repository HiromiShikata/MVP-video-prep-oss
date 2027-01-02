import { useState } from "react";
import { ApiError } from "../../api/apiClient";
import { routePaths } from "../../routing/routes";
import { navigateTo } from "../../routing/useLocation";
import { useStyleGuideDetail } from "../style-guide-detail/adapter/repository/useStyleGuideDetail";
import {
	formFromRules,
	hasStyleRuleFormErrors,
	NO_STYLE_RULE_FORM_ERRORS,
	toStyleRuleValues,
	validateStyleRuleForm,
	type StyleRuleForm,
	type StyleRuleFormErrors,
} from "./domain/styleRuleForm";
import { StyleGuideEditView } from "./adapter/presentation/StyleGuideEditView";
import { saveStyleGuideRules } from "./adapter/repository/saveStyleGuideRules";

export type StyleGuideEditScreenProps = {
	tenantId: string;
	styleGuideId: string;
};

const saveFailureMessage = (error: unknown): string =>
	error instanceof ApiError && error.status === 0
		? "通信できませんでした。時間をおいて再度お試しください。"
		: "制作基準を保存できませんでした。入力内容を確認して再度お試しください。";

export function StyleGuideEditScreen({
	tenantId,
	styleGuideId,
}: StyleGuideEditScreenProps) {
	const { guide, rules, reloadAll } = useStyleGuideDetail(
		tenantId,
		styleGuideId,
	);
	const [edited, setEdited] = useState<StyleRuleForm | null>(null);
	const [errors, setErrors] = useState<StyleRuleFormErrors>(
		NO_STYLE_RULE_FORM_ERRORS,
	);
	const [isSaving, setIsSaving] = useState(false);
	const [failure, setFailure] = useState<string | null>(null);

	const savedRules =
		rules.state.status === "loaded" ? rules.state.data.items : null;
	const form =
		edited ?? (savedRules === null ? null : formFromRules(savedRules));
	const base = routePaths.tenantSection(
		tenantId,
		`style-guides/${encodeURIComponent(styleGuideId)}`,
	);

	const save = () => {
		if (form === null || savedRules === null) {
			return;
		}
		const nextErrors = validateStyleRuleForm(form);
		setErrors(nextErrors);
		if (hasStyleRuleFormErrors(nextErrors)) {
			return;
		}
		setIsSaving(true);
		setFailure(null);
		saveStyleGuideRules(
			tenantId,
			styleGuideId,
			savedRules,
			toStyleRuleValues(form),
			form.status,
		).then(
			() => navigateTo(base),
			(error: unknown) => {
				setIsSaving(false);
				setFailure(saveFailureMessage(error));
			},
		);
	};

	return (
		<StyleGuideEditView
			title={
				guide.state.status === "loaded"
					? guide.state.data.name
					: "制作基準の編集"
			}
			breadcrumbs={[
				{
					label: "制作基準",
					href: routePaths.tenantSection(tenantId, "style-guides"),
				},
				{ label: "制作基準の詳細", href: base },
				{ label: "制作基準の編集" },
			]}
			form={form}
			loadState={rules.state}
			errors={errors}
			isSaving={isSaving}
			saveFailureMessage={failure}
			onRetry={reloadAll}
			onChange={setEdited}
			onSave={save}
		/>
	);
}
