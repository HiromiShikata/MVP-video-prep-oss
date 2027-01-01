import { MEDIA_UPLOAD_MAX_TOTAL_BYTES } from "../../../../../src/domain/entity/mediaUploadLimit";

/** The largest source media the server accepts; the server refuses a larger total with 413. */
export const exceedsSourceMediaLimit = (sizeBytes: number): boolean =>
	sizeBytes > MEDIA_UPLOAD_MAX_TOTAL_BYTES;

/** The message for a stable refusal code from the upload routes, or null for any other code. */
export const uploadRefusalMessage = (
	code: string | undefined,
): string | null => {
	switch (code) {
		case "part_too_large":
			return "送信した部分が大きすぎるため、登録を取り消しました。もう一度登録してください。";
		case "total_too_large":
			return "素材が 5 GB を超えているため、登録できません。";
		case "part_number_out_of_range":
			return "素材が大きすぎるため、登録できません。";
		default:
			return null;
	}
};
