import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { nextTabKey, Tabs, type TabItem } from "./Tabs";

const items: ReadonlyArray<TabItem> = [
	{ key: "a", label: "A" },
	{ key: "b", label: "B" },
	{ key: "c", label: "C" },
];

describe("nextTabKey", () => {
	it.each<{
		name: string;
		selected: string;
		key: string;
		expected: string | null;
	}>([
		{
			name: "ArrowRight moves to the next tab",
			selected: "a",
			key: "ArrowRight",
			expected: "b",
		},
		{
			name: "ArrowRight wraps from the last tab",
			selected: "c",
			key: "ArrowRight",
			expected: "a",
		},
		{
			name: "ArrowLeft moves to the previous tab",
			selected: "b",
			key: "ArrowLeft",
			expected: "a",
		},
		{
			name: "ArrowLeft wraps from the first tab",
			selected: "a",
			key: "ArrowLeft",
			expected: "c",
		},
		{
			name: "Home selects the first tab",
			selected: "c",
			key: "Home",
			expected: "a",
		},
		{
			name: "End selects the last tab",
			selected: "a",
			key: "End",
			expected: "c",
		},
		{
			name: "other keys do nothing",
			selected: "a",
			key: "Enter",
			expected: null,
		},
	])("$name", ({ selected, key, expected }) => {
		expect(nextTabKey(items, selected, key)).toBe(expected);
	});

	it("returns null for an empty tab list", () => {
		expect(nextTabKey([], "a", "ArrowRight")).toBeNull();
	});
});

describe("Tabs", () => {
	it("exposes the tab roles and only the selected tab is in the tab order", () => {
		const markup = renderToStaticMarkup(
			<Tabs
				label="切り替え"
				items={items}
				selectedKey="b"
				onSelect={() => {}}
			/>,
		);
		expect(markup).toContain('role="tablist"');
		expect(markup).toContain('aria-label="切り替え"');
		expect(markup.match(/role="tab"/g)).toHaveLength(3);
		expect(markup.match(/tabindex="0"/g)).toHaveLength(1);
		expect(markup).toMatch(/aria-selected="true"[^>]*>B</);
	});
});
