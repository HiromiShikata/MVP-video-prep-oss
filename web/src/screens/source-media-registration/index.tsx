import { useRef, useState } from "react";
import { browserApiClient } from "../../api/browserApiClient";
import { ApiError } from "../../api/apiClient";
import { uploadRefusalMessage } from "./domain/uploadLimits";
import { routePaths } from "../../routing/routes";
import { navigateTo } from "../../routing/useLocation";
import {
	SourceMediaRegistrationView,
	type SourceMediaUploadProgress,
} from "./adapter/presentation/SourceMediaRegistrationView";
import {
	SourceMediaPartError,
	SourceMediaUploadCancelledError,
	uploadSourceMedia,
} from "./adapter/repository/sourceMediaUpload";
import { readVideoDurationSeconds } from "./adapter/repository/readVideoDurationSeconds";
import { checkAudioTrack } from "./adapter/repository/extractAudio";
import { acceptedVideoContentTypeOf } from "../../format/videoFile";
import {
	hasSourceMediaRegistrationErrors,
	initialSourceMediaRegistrationForm,
	NO_SOURCE_MEDIA_REGISTRATION_ERRORS,
	validateSourceMediaRegistrationForm,
	type SourceMediaRegistrationErrors,
	type SourceMediaRegistrationForm,
} from "./domain/sourceMediaRegistrationForm";

export type SourceMediaRegistrationScreenProps = {
	tenantId: string;
};

const failureMessage = (error: unknown): string => {
	if (error instanceof ApiError) {
		const refusal = uploadRefusalMessage(error.code);
		if (refusal !== null) return refusal;
	}
	if (error instanceof SourceMediaPartError) {
		const cause = error.cause;
		const refusal =
			cause instanceof ApiError ? uploadRefusalMessage(cause.code) : null;
		if (refusal !== null) return refusal;
		return `${error.partNumber} 番目のパートの送信に失敗しました。送信は取り消されました。もう一度登録してください。`;
	}
	if (error instanceof ApiError && error.status === 0) {
		return "通信できませんでした。時間をおいて再度お試しください。";
	}
	return "素材を登録できませんでした。入力内容を確認して再度お試しください。";
};

export function SourceMediaRegistrationScreen({
	tenantId,
}: SourceMediaRegistrationScreenProps) {
	const [form, setForm] = useState<SourceMediaRegistrationForm>(
		initialSourceMediaRegistrationForm,
	);
	const [errors, setErrors] = useState<SourceMediaRegistrationErrors>(
		NO_SOURCE_MEDIA_REGISTRATION_ERRORS,
	);
	const [durationSeconds, setDurationSeconds] = useState<number | null>(null);
	const [audioProblem, setAudioProblem] = useState<string | null>(null);
	const [isSending, setIsSending] = useState(false);
	const [progress, setProgress] = useState<SourceMediaUploadProgress | null>(
		null,
	);
	const [failure, setFailure] = useState<string | null>(null);
	const controllerRef = useRef<AbortController | null>(null);
	const listPath = routePaths.tenantSection(tenantId, "source-media");

	const selectFile = (file: File | null) => {
		setForm((current) => ({ ...current, file }));
		setDurationSeconds(null);
		setAudioProblem(null);
		if (file !== null) {
			checkAudioTrack(file).then((check) => {
				if (check.ok) {
					return;
				}
				setAudioProblem(check.message);
				setErrors((current) => ({ ...current, file: check.message }));
			});
		}
		if (file === null) {
			return;
		}
		readVideoDurationSeconds(file).then(
			(seconds) => setDurationSeconds(seconds),
			() =>
				setErrors((current) => ({
					...current,
					file: "動画の尺を読み取れませんでした。別のファイルを選んでください。",
				})),
		);
	};

	const submit = () => {
		const nextErrors = validateSourceMediaRegistrationForm(form);
		if (audioProblem !== null) {
			setErrors({ ...nextErrors, file: audioProblem });
			return;
		}
		setErrors(nextErrors);
		if (
			hasSourceMediaRegistrationErrors(nextErrors) ||
			form.file === null ||
			durationSeconds === null
		) {
			return;
		}
		const contentType = acceptedVideoContentTypeOf(form.file);
		if (contentType === null) {
			setErrors({
				...nextErrors,
				file: "MP4 か MOV の動画を選んでください。",
			});
			return;
		}
		const controller = new AbortController();
		controllerRef.current = controller;
		setIsSending(true);
		setFailure(null);
		setProgress({ completedParts: 0, totalParts: 0 });
		uploadSourceMedia(browserApiClient, {
			tenantId,
			name: form.name.trim(),
			durationSeconds,
			contentType,
			file: form.file,
			signal: controller.signal,
			onPartsUploaded: (completedParts, totalParts) =>
				setProgress({ completedParts, totalParts }),
		}).then(
			() => {
				controllerRef.current = null;
				navigateTo(listPath);
			},
			(error: unknown) => {
				controllerRef.current = null;
				setIsSending(false);
				setProgress(null);
				setFailure(
					error instanceof SourceMediaUploadCancelledError
						? "送信を取りやめました。素材は登録されません。"
						: failureMessage(error),
				);
			},
		);
	};

	return (
		<SourceMediaRegistrationView
			breadcrumbs={[{ label: "素材", href: listPath }, { label: "素材の登録" }]}
			form={form}
			errors={errors}
			durationSeconds={durationSeconds}
			isSending={isSending}
			progress={progress}
			failureMessage={failure}
			onChangeName={(name) => setForm((current) => ({ ...current, name }))}
			onSelectFile={selectFile}
			onChangeRightsConfirmed={(rightsConfirmed) =>
				setForm((current) => ({ ...current, rightsConfirmed }))
			}
			onSubmit={submit}
			onCancel={() => controllerRef.current?.abort()}
		/>
	);
}
