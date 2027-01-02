import { describe, expect, it } from "vitest";
import {
	MEDIA_UPLOAD_MAX_TOTAL_BYTES,
	UPLOAD_PART_MAX_BYTES,
	UPLOAD_PART_MAX_NUMBER,
	partsWithSizes,
	uploadPartRefusal,
} from "./mediaUploadLimit";

const MiB = 1024 * 1024;
const GiB = 1024 * MiB;

describe("media upload limits", () => {
	it("declares the part size, part count and total size the server accepts", () => {
		expect(UPLOAD_PART_MAX_BYTES).toBe(8 * MiB);
		expect(UPLOAD_PART_MAX_NUMBER).toBe(10_000);
		expect(MEDIA_UPLOAD_MAX_TOTAL_BYTES).toBe(5 * GiB);
	});

	it("refuses a part by its number, size or the media total", () => {
		const cases = [
			{
				name: "first part within every limit",
				input: { partNumber: 1, sizeBytes: 1, otherPartsBytes: 0 },
				expected: null,
			},
			{
				name: "last allowed part number at full part size",
				input: {
					partNumber: UPLOAD_PART_MAX_NUMBER,
					sizeBytes: UPLOAD_PART_MAX_BYTES,
					otherPartsBytes: 0,
				},
				expected: null,
			},
			{
				name: "part number above the maximum",
				input: {
					partNumber: UPLOAD_PART_MAX_NUMBER + 1,
					sizeBytes: 1,
					otherPartsBytes: 0,
				},
				expected: "part_number_out_of_range",
			},
			{
				name: "part number zero",
				input: { partNumber: 0, sizeBytes: 1, otherPartsBytes: 0 },
				expected: "part_number_out_of_range",
			},
			{
				name: "fractional part number",
				input: { partNumber: 1.5, sizeBytes: 1, otherPartsBytes: 0 },
				expected: "part_number_out_of_range",
			},
			{
				name: "part one byte over the part size",
				input: {
					partNumber: 1,
					sizeBytes: UPLOAD_PART_MAX_BYTES + 1,
					otherPartsBytes: 0,
				},
				expected: "part_too_large",
			},
			{
				name: "total lands exactly on the 5 GiB limit",
				input: {
					partNumber: 641,
					sizeBytes: UPLOAD_PART_MAX_BYTES,
					otherPartsBytes: MEDIA_UPLOAD_MAX_TOTAL_BYTES - UPLOAD_PART_MAX_BYTES,
				},
				expected: null,
			},
			{
				name: "total one byte over the 5 GiB limit",
				input: {
					partNumber: 641,
					sizeBytes: UPLOAD_PART_MAX_BYTES,
					otherPartsBytes:
						MEDIA_UPLOAD_MAX_TOTAL_BYTES - UPLOAD_PART_MAX_BYTES + 1,
				},
				expected: "total_too_large",
			},
			{
				name: "a number checked before size and total",
				input: {
					partNumber: UPLOAD_PART_MAX_NUMBER + 1,
					sizeBytes: UPLOAD_PART_MAX_BYTES + 1,
					otherPartsBytes: MEDIA_UPLOAD_MAX_TOTAL_BYTES,
				},
				expected: "part_number_out_of_range",
			},
		];
		for (const c of cases)
			expect({ name: c.name, refusal: uploadPartRefusal(c.input) }).toEqual({
				name: c.name,
				refusal: c.expected,
			});
	});

	it("treats a stored part without a size as a full part", () => {
		expect(
			partsWithSizes([
				{ partNumber: 1, etag: "e1", sizeBytes: 5 },
				{ partNumber: 2, etag: "e2" },
			]),
		).toEqual([
			{ partNumber: 1, etag: "e1", sizeBytes: 5 },
			{ partNumber: 2, etag: "e2", sizeBytes: UPLOAD_PART_MAX_BYTES },
		]);
	});
});
