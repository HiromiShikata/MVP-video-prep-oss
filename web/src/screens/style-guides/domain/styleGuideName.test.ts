import { describe, expect, it } from "vitest";
import { validateStyleGuideName } from "./styleGuideName";

describe("validateStyleGuideName", () => {
	it.each([
		{ name: "", expected: "name_empty" },
		{ name: "   ", expected: "name_empty" },
		{ name: "Short-form talk", expected: null },
	])("returns $expected for '$name'", ({ name, expected }) => {
		expect(validateStyleGuideName(name)).toBe(expected);
	});
});
