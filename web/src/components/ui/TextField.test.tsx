import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TextField, type TextFieldProps } from "./TextField";

const baseProps: TextFieldProps = {
	id: "name",
	label: "名前",
	value: "",
	onChange: () => {},
};

describe("TextField", () => {
	it.each<{
		name: string;
		props: Partial<TextFieldProps>;
		contains: ReadonlyArray<string>;
		absent: ReadonlyArray<string>;
	}>([
		{
			name: "links the label to the input by id",
			props: {},
			contains: ['for="name"', 'id="name"', 'name="name"'],
			absent: ["aria-invalid", "aria-describedby"],
		},
		{
			name: "marks a required field in the label and on the input",
			props: { required: true },
			contains: ["required", "text-danger"],
			absent: [],
		},
		{
			name: "shows the error text and links it to the input",
			props: { error: "必須です" },
			contains: [
				'aria-invalid="true"',
				'aria-describedby="name-error"',
				'id="name-error"',
				"必須です",
				"border-danger",
			],
			absent: [],
		},
		{
			name: "read-only input keeps its value and is not editable",
			props: { value: "fixed", readOnly: true },
			contains: ['value="fixed"', 'readOnly=""', "bg-muted"],
			absent: [],
		},
	])("$name", ({ props, contains, absent }) => {
		const markup = renderToStaticMarkup(
			<TextField {...baseProps} {...props} />,
		);
		for (const expected of contains) {
			expect(markup).toContain(expected);
		}
		for (const unexpected of absent) {
			expect(markup).not.toContain(unexpected);
		}
	});
});
