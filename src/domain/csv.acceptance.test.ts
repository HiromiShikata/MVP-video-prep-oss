import { describe, expect, it } from "vitest";
import { buildCsvText, escapeCsvCell } from "./csv";

describe("escapeCsvCell", () => {
	it.each([
		{ name: "plain text", value: "Intro", expected: "Intro" },
		{ name: "empty text", value: "", expected: "" },
		{ name: "comma is quoted", value: "a,b", expected: '"a,b"' },
		{
			name: "double quote is doubled and quoted",
			value: 'say "hi"',
			expected: '"say ""hi"""',
		},
		{
			name: "line feed is quoted",
			value: "line\nbreak",
			expected: '"line\nbreak"',
		},
		{
			name: "equals sign at the head is prefixed",
			value: "=1+1",
			expected: "'=1+1",
		},
		{ name: "plus sign at the head is prefixed", value: "+1", expected: "'+1" },
		{
			name: "minus sign at the head is prefixed",
			value: "-1",
			expected: "'-1",
		},
		{
			name: "at sign at the head is prefixed",
			value: "@cmd",
			expected: "'@cmd",
		},
		{ name: "tab at the head is prefixed", value: "\tx", expected: "'\tx" },
		{
			name: "carriage return at the head is prefixed and quoted",
			value: "\rx",
			expected: '"\'\rx"',
		},
		{
			name: "formula at the head with a quote is prefixed then quoted",
			value: '=HYPERLINK("x")',
			expected: '"\'=HYPERLINK(""x"")"',
		},
		{
			name: "equals sign after the head is not prefixed",
			value: "a=b",
			expected: "a=b",
		},
	])("$name", ({ value, expected }) => {
		expect(escapeCsvCell(value)).toBe(expected);
	});
});

describe("buildCsvText", () => {
	it("joins cells with commas, rows with CRLF, and escapes every cell", () => {
		expect(
			buildCsvText([
				["title", "reason"],
				["Opening", "=sum"],
				["a,b", "ok"],
			]),
		).toBe('title,reason\r\nOpening,\'=sum\r\n"a,b",ok');
	});
});
