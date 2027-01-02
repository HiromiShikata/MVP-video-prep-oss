export const SOURCE_MEDIA_PART_BYTES = 8 * 1024 * 1024;

export type UploadPartRange = {
	partNumber: number;
	start: number;
	end: number;
};

export const planUploadParts = (
	sizeBytes: number,
	partBytes: number = SOURCE_MEDIA_PART_BYTES,
): ReadonlyArray<UploadPartRange> => {
	if (!Number.isInteger(partBytes) || partBytes <= 0) {
		throw new RangeError("partBytes must be a positive integer");
	}
	const ranges: UploadPartRange[] = [];
	for (let start = 0, partNumber = 1; start < sizeBytes; partNumber += 1) {
		const end = Math.min(start + partBytes, sizeBytes);
		ranges.push({ partNumber, start, end });
		start = end;
	}
	return ranges;
};

export const uploadProgressPercent = (
	completedParts: number,
	totalParts: number,
): number =>
	totalParts <= 0 ? 0 : Math.floor((completedParts * 100) / totalParts);
