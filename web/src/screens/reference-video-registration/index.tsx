import { useRef, useState } from "react";
import { ApiError } from "../../api/apiClient";
import { routePaths } from "../../routing/routes";
import { navigateTo } from "../../routing/useLocation";
import { canOperate, type SessionState } from "../../session/session";
import type { ProcessingFailureCode } from "../../../../src/domain/entity/processingState";
import {
	ReferenceVideoRegistrationView,
	type ReferenceVideoDraftState,
} from "./adapter/presentation/ReferenceVideoRegistrationView";
import {
	registerStyleGuideReferenceVideo,
	startStyleGuideDraftRules,
} from "./adapter/repository/registerStyleGuideReferenceVideo";
import { readVideoDurationSeconds } from "./adapter/repository/readVideoDuration";
import {
	hasReferenceVideoFormErrors,
	initialReferenceVideoForm,
	NO_REFERENCE_VIDEO_FORM_ERRORS,
	referenceVideoDurationError,
	validateReferenceVideoForm,
	type ReferenceVideoForm,
	type ReferenceVideoFormErrors,
} from "./domain/referenceVideoForm";

export type ReferenceVideoRegistrationScreenProps = {
	tenantId: string;
	styleGuideId: string;
	session: SessionState;
};

const registrationFailureMessage = (error: unknown): string => {
	if (error instanceof ApiError && error.status === 0) {
		return "通信できませんでした。時間をおいて再度お試しください。";
	}
	return "参考動画を登録できませんでした。ファイルと尺を確認して再度お試しください。";
};

const draftFailureMessage = (error: unknown): string => {
	if (error instanceof ApiError && error.status === 0) {
		return "通信できませんでした。時間をおいて再度お試しください。";
	}
	if (error instanceof ApiError && error.code === "limit_reached") {
		return "AI の利用上限に達したため、案を作成できませんでした。時間をおいて作り直してください。";
	}
	return "案を作成できませんでした。作り直してください。";
};

export function ReferenceVideoRegistrationScreen({
	tenantId,
	styleGuideId,
	session,
}: ReferenceVideoRegistrationScreenProps) {
	const [form, setForm] = useState<ReferenceVideoForm>(
		initialReferenceVideoForm,
	);
	const [errors, setErrors] = useState<ReferenceVideoFormErrors>(
		NO_REFERENCE_VIDEO_FORM_ERRORS,
	);
	const [isSaving, setIsSaving] = useState(false);
	const [failureMessage, setFailureMessage] = useState<string | null>(null);
	const [draft, setDraft] = useState<ReferenceVideoDraftState>({
		status: "idle",
	});
	const [registeredVideoId, setRegisteredVideoId] = useState<string | null>(
		null,
	);
	const controllerRef = useRef<AbortController | null>(null);
	const chosenFileRef = useRef<File | null>(null);
	const base = routePaths.tenantSection(
		tenantId,
		`style-guides/${encodeURIComponent(styleGuideId)}`,
	);
	const canEditStyleGuide = canOperate(session, "style_guide", "edit");

	const submit = () => {
		const nextErrors = validateReferenceVideoForm(form);
		setErrors(nextErrors);
		if (
			hasReferenceVideoFormErrors(nextErrors) ||
			form.file === null ||
			form.durationSeconds === null
		) {
			return;
		}
		const seconds = form.durationSeconds;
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
			(created) => {
				controllerRef.current = null;
				setIsSaving(false);
				setRegisteredVideoId(created.id);
				runDraft(created.id);
			},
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

	/**
	 * Starts the draft of the style guide rules for a registered video. Success
	 * opens the style guide, where the draft rules are marked 案; a failure keeps
	 * the video registered and offers to run the draft again, with the reason.
	 */
	const runDraft = (referenceVideoId: string) => {
		setDraft({ status: "drafting" });
		startStyleGuideDraftRules(
			tenantId,
			styleGuideId,
			referenceVideoId,
			new AbortController().signal,
		).then(
			() => navigateTo(base),
			(error: unknown) =>
				setDraft({
					status: "failed",
					message: draftFailureMessage(error),
					reasonCode:
						error instanceof ApiError
							? (error.code as ProcessingFailureCode)
							: "unknown",
				}),
		);
	};

	/** Reads the length of the chosen file; a result for a file replaced meanwhile is ignored. */
	const selectFile = (file: File | null) => {
		chosenFileRef.current = file;
		setForm({ ...initialReferenceVideoForm, file });
		setErrors(NO_REFERENCE_VIDEO_FORM_ERRORS);
		if (file === null) {
			return;
		}
		readVideoDurationSeconds(file).then(
			(seconds) => {
				if (chosenFileRef.current === file) {
					setForm((current) => ({ ...current, durationSeconds: seconds }));
				}
			},
			(error: unknown) => {
				console.error(error);
				if (chosenFileRef.current === file) {
					setErrors({ file: null, duration: referenceVideoDurationError });
				}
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
			draft={draft}
			onSelectFile={selectFile}
			onSubmit={submit}
			onCancel={() => controllerRef.current?.abort()}
			onRetryDraft={() => {
				if (registeredVideoId !== null && canEditStyleGuide) {
					runDraft(registeredVideoId);
				}
			}}
			onOpenStyleGuide={() => navigateTo(base)}
			canRerun={canEditStyleGuide}
		/>
	);
}
