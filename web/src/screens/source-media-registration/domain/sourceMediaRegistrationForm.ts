import { isAcceptedVideoFile } from "../../../format/videoFile";

export type SourceMediaRegistrationForm = {
	name: string;
	file: File | null;
	/** The rights consent. Registration is refused without it. */
	rightsConfirmed: boolean;
};

export type SourceMediaRegistrationErrors = {
	name: string | null;
	file: string | null;
	rightsConfirmed: string | null;
};

export const NO_SOURCE_MEDIA_REGISTRATION_ERRORS: SourceMediaRegistrationErrors =
	{ name: null, file: null, rightsConfirmed: null };

export const initialSourceMediaRegistrationForm: SourceMediaRegistrationForm = {
	name: "",
	file: null,
	rightsConfirmed: false,
};

export const validateSourceMediaRegistrationForm = (
	form: SourceMediaRegistrationForm,
): SourceMediaRegistrationErrors => {
	let file: string | null = null;
	if (form.file === null) {
		file = "動画のファイルを選んでください。";
	} else if (!isAcceptedVideoFile(form.file)) {
		file = "MP4 か MOV の動画を選んでください。";
	}
	return {
		name: form.name.trim() === "" ? "名前を入力してください。" : null,
		file,
		rightsConfirmed: form.rightsConfirmed
			? null
			: "素材の利用の許諾（出演者と権利者）を確認してください。",
	};
};

export const hasSourceMediaRegistrationErrors = (
	errors: SourceMediaRegistrationErrors,
): boolean =>
	errors.name !== null ||
	errors.file !== null ||
	errors.rightsConfirmed !== null;
