import { isAcceptedVideoFile } from "../../../format/videoFile";
import { parseTimecode } from "../../../format/timecode";

export type ReferenceVideoKind = "finished";

export type ReferenceVideoForm = {
	file: File | null;
	durationText: string;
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
	durationText: "",
	kind: "finished",
};

export const validateReferenceVideoForm = (
	form: ReferenceVideoForm,
): ReferenceVideoFormErrors => {
	const seconds = parseTimecode(form.durationText);
	let file: string | null = null;
	if (form.file === null) {
		file = "動画のファイルを選んでください。";
	} else if (!isAcceptedVideoFile(form.file)) {
		file = "MP4 か MOV の動画を選んでください。";
	}
	return {
		file,
		duration:
			seconds === null || seconds === 0
				? "00:00:00 の形で、1 秒以上を入力してください。"
				: null,
	};
};

export const hasReferenceVideoFormErrors = (
	errors: ReferenceVideoFormErrors,
): boolean => errors.file !== null || errors.duration !== null;
