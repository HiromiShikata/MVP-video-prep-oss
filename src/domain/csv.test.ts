import { describe, expect, it } from "vitest";
import { buildCsvText, escapeCsvCell, parseCsv } from "./csv";

describe("parseCsv", () => {
	it("parses quoted cells, doubled quotes and records with their physical line numbers", () => {
		const text = 'a,b\r\n"x, y","say ""hi"""\r\n\r\n"multi\nline",z\n';
		expect(parseCsv(text)).toEqual([
			{ lineNumber: 1, cells: ["a", "b"] },
			{ lineNumber: 2, cells: ["x, y", 'say "hi"'] },
			{ lineNumber: 4, cells: ["multi\nline", "z"] },
		]);
	});
});

describe("escapeCsvCell and buildCsvText", () => {
	it("quotes only cells containing a comma, quote or line break", () => {
		const cases = [
			{ value: "plain", expected: "plain" },
			{ value: "a,b", expected: '"a,b"' },
			{ value: 'say "x"', expected: '"say ""x"""' },
			{ value: "line\nbreak", expected: '"line\nbreak"' },
		];
		expect(cases.map((c) => escapeCsvCell(c.value))).toEqual(
			cases.map((c) => c.expected),
		);
		expect(
			buildCsvText([
				["h1", "h2"],
				["a,b", "c"],
			]),
		).toBe('h1,h2\r\n"a,b",c');
	});
});
