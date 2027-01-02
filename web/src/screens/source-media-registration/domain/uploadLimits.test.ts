import { describe, expect, it } from "vitest";
import { exceedsSourceMediaLimit, uploadRefusalMessage } from "./uploadLimits";

const GiB = 1024 * 1024 * 1024;

describe("exceedsSourceMediaLimit", () => {
	it.each([
		{ name: "exactly 5 GiB", size: 5 * GiB, expected: false },
		{ name: "one byte over 5 GiB", size: 5 * GiB + 1, expected: true },
	])("judges $name", ({ size, expected }) => {
		expect(exceedsSourceMediaLimit(size)).toBe(expected);
	});
});

describe("uploadRefusalMessage", () => {
	it.each([
		{
			code: "part_too_large",
			expected:
				"送信した部分が大きすぎるため、登録を取り消しました。もう一度登録してください。",
		},
		{
			code: "total_too_large",
			expected: "素材が 5 GB を超えているため、登録できません。",
		},
		{
			code: "part_number_out_of_range",
			expected: "素材が大きすぎるため、登録できません。",
		},
	])("explains $code to the user", ({ code, expected }) => {
		expect(uploadRefusalMessage(code)).toBe(expected);
	});

	it("returns null for a code that is not an upload refusal", () => {
		expect(uploadRefusalMessage("service_failed")).toBeNull();
		expect(uploadRefusalMessage(undefined)).toBeNull();
	});
});
