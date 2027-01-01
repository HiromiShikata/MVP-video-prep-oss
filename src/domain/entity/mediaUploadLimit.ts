export const UPLOAD_PART_MAX_BYTES = 8 * 1024 * 1024;
export const UPLOAD_PART_MAX_NUMBER = 10_000;
export const MEDIA_UPLOAD_MAX_TOTAL_BYTES = 5 * 1024 * 1024 * 1024;

export type UploadPartRefusalReason =
	"part_number_out_of_range" | "part_too_large" | "total_too_large";

export const uploadPartRefusal = (input: {
	partNumber: number;
	sizeBytes: number;
	otherPartsBytes: number;
}): UploadPartRefusalReason | null => {
	if (
		!Number.isInteger(input.partNumber) ||
		input.partNumber < 1 ||
		input.partNumber > UPLOAD_PART_MAX_NUMBER
	)
		return "part_number_out_of_range";
	if (input.sizeBytes > UPLOAD_PART_MAX_BYTES) return "part_too_large";
	if (input.otherPartsBytes + input.sizeBytes > MEDIA_UPLOAD_MAX_TOTAL_BYTES)
		return "total_too_large";
	return null;
};

/** A part as stored in an upload session. Sessions written before sizes were kept have no size; such a part counts as a full part, the conservative figure for the total. */
export const partsWithSizes = (
	parts: readonly { partNumber: number; etag: string; sizeBytes?: number }[],
): { partNumber: number; etag: string; sizeBytes: number }[] =>
	parts.map((part) => ({
		partNumber: part.partNumber,
		etag: part.etag,
		sizeBytes: part.sizeBytes ?? UPLOAD_PART_MAX_BYTES,
	}));
