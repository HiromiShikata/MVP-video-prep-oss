import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
	OptionCheckboxes,
	type OptionCheckboxesProps,
} from "./OptionCheckboxes";

const base: OptionCheckboxesProps = {
	legend: "組織",
	options: [
		{ id: "o1", name: "Team A" },
		{ id: "o2", name: "Team B" },
	],
	selectedIds: ["o2"],
	onToggle: () => {},
	emptyMessage: "組織はまだありません。",
};

describe("OptionCheckboxes", () => {
	it.each<{
		name: string;
		props: OptionCheckboxesProps;
		contains: ReadonlyArray<string>;
		absent: ReadonlyArray<string>;
	}>([
		{
			name: "one checkbox per option, checked for the selected ids",
			props: base,
			contains: ['type="checkbox"', ">Team A<", ">Team B<", "checked"],
			absent: ["組織はまだありません。"],
		},
		{
			name: "no options shows the empty message and no checkbox",
			props: { ...base, options: [] },
			contains: ["組織はまだありません。"],
			absent: ['type="checkbox"'],
		},
		{
			name: "disabled disables every checkbox",
			props: { ...base, disabled: true },
			contains: ["disabled"],
			absent: [],
		},
	])("$name", ({ props, contains, absent }) => {
		const markup = renderToStaticMarkup(<OptionCheckboxes {...props} />);
		for (const expected of contains) {
			expect(markup).toContain(expected);
		}
		for (const unexpected of absent) {
			expect(markup).not.toContain(unexpected);
		}
	});
});
