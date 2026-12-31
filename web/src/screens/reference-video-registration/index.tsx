import { useRef, useState } from "react";
import { ApiError } from "../../api/apiClient";
import { routePaths } from "../../routing/routes";
import { navigateTo } from "../../routing/useLocation";
import { parseTimecode } from "../../format/timecode";
import { ReferenceVideoRegistrationView } from "./adapter/presentation/ReferenceVideoRegistrationView";
import { registerStyleGuideReferenceVideo } from "./adapter/repository/registerStyleGuideReferenceVideo";
import {
	hasReferenceVideoFormErrors,
	initialReferenceVideoForm,
	NO_REFERENCE_VIDEO_FORM_ERRORS,
	validateReferenceVideoForm,
	type ReferenceVideoForm,
	type ReferenceVideoFormErrors,
} from "./domain/referenceVideoForm";

export type ReferenceVideoRegistrationScreenProps = {
	tenantId: string;
	styleGuideId: string;
};

const registrationFailureMessage = (error: unknown): string => {
	if (error instanceof ApiError && error.status === 0) {
		return "通信できませんでした。時間をおいて再度お試しください。";
	}
	return "参考動画を登録できませんでした。ファイルと尺を確認して再度お試しください。";
};

export function ReferenceVideoRegistrationScreen({
	tenantId,
	styleGuideId,
}: ReferenceVideoRegistrationScreenProps) {
	const [form, setForm] = useState<ReferenceVideoForm>(
		initialReferenceVideoForm,
	);
	const [errors, setErrors] = useState<ReferenceVideoFormErrors>(
		NO_REFERENCE_VIDEO_FORM_ERRORS,
	);
	const [isSaving, setIsSaving] = useState(false);
	const [failureMessage, setFailureMessage] = useState<string | null>(null);
	const controllerRef = useRef<AbortController | null>(null);
	const base = routePaths.tenantSection(
		tenantId,
		`style-guides/${encodeURIComponent(styleGuideId)}`,
	);

	const submit = () => {
		const nextErrors = validateReferenceVideoForm(form);
		setErrors(nextErrors);
		const seconds = parseTimecode(form.durationText);
		if (
			hasReferenceVideoFormErrors(nextErrors) ||
			form.file === null ||
			seconds === null
		) {
			return;
		}
		const controller = new AbortController();
		controllerRef.current = controller;
		setIsSaving(true);
		setFailureMessage(null);
		registerStyleGuideReferenceVideo(
			tenantId,
			styleGuideId,
			{ file: form.file, durationSeconds: seconds },
			controller.signal,
		).then(
			() => navigateTo(base),
			(error: unknown) => {
				controllerRef.current = null;
				setIsSaving(false);
				setFailureMessage(
					controller.signal.aborted
						? "送信を取りやめました。"
						: registrationFailureMessage(error),
				);
			},
		);
	};

	return (
		<ReferenceVideoRegistrationView
			breadcrumbs={[
				{
					label: "制作基準",
					href: routePaths.tenantSection(tenantId, "style-guides"),
				},
				{ label: "制作基準の詳細", href: base },
				{ label: "参考動画の登録" },
			]}
			form={form}
			errors={errors}
			isSaving={isSaving}
			failureMessage={failureMessage}
			onSelectFile={(file) => setForm((current) => ({ ...current, file }))}
			onChangeDuration={(durationText) =>
				setForm((current) => ({ ...current, durationText }))
			}
			onSubmit={submit}
			onCancel={() => controllerRef.current?.abort()}
		/>
	);
}
