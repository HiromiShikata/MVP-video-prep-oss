import { isAcceptedVideoFile } from "../../../format/videoFile";

export type ReferenceVideoKind = "finished";

export type ReferenceVideoForm = {
	file: File | null;
	/** The length read from the chosen file, in whole seconds; null until it is read. */
	durationSeconds: number | null;
	kind: ReferenceVideoKind;
};

export type ReferenceVideoFormErrors = {
	file: string | null;
	duration: string | null;
};

export const NO_REFERENCE_VIDEO_FORM_ERRORS: ReferenceVideoFormErrors = {
	file: null,
	duration: null,
};

export const initialReferenceVideoForm: ReferenceVideoForm = {
	file: null,
	durationSeconds: null,
	kind: "finished",
};

export const referenceVideoDurationError =
	"動画の尺を読み取れませんでした。1 秒以上の動画を選び直してください。";

export const validateReferenceVideoForm = (
	form: ReferenceVideoForm,
): ReferenceVideoFormErrors => {
	let file: string | null = null;
	if (form.file === null) {
		file = "動画のファイルを選んでください。";
	} else if (!isAcceptedVideoFile(form.file)) {
		file = "MP4 か MOV の動画を選んでください。";
	}
	return {
		file,
		duration:
			form.durationSeconds === null || form.durationSeconds < 1
				? referenceVideoDurationError
				: null,
	};
};

export const hasReferenceVideoFormErrors = (
	errors: ReferenceVideoFormErrors,
): boolean => errors.file !== null || errors.duration !== null;
