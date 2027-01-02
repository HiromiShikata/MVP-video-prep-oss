import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SelectField } from "./SelectField";

describe("SelectField", () => {
	it("labels the select and marks the selected option", () => {
		const markup = renderToStaticMarkup(
			<SelectField
				id="display-language"
				label="表示言語"
				value="en"
				options={[
					{ value: "ja", label: "日本語" },
					{ value: "en", label: "English" },
				]}
				onChange={() => {}}
			/>,
		);
		expect(markup).toContain('for="display-language"');
		expect(markup).toContain('id="display-language"');
		expect(markup).toMatch(/<option value="en" selected="">English<\/option>/);
		expect(markup).toContain('<option value="ja">日本語</option>');
	});

	it("disables the select when asked", () => {
		const markup = renderToStaticMarkup(
			<SelectField
				id="x"
				label="x"
				value="a"
				options={[{ value: "a", label: "a" }]}
				onChange={() => {}}
				disabled
			/>,
		);
		expect(markup).toContain("disabled");
	});
});
