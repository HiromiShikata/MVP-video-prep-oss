import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Button, type ButtonProps } from "./Button";

describe("Button", () => {
	it.each<{
		name: string;
		props: ButtonProps;
		contains: ReadonlyArray<string>;
		absent: ReadonlyArray<string>;
	}>([
		{
			name: "primary variant by default",
			props: { children: "保存" },
			contains: [
				"bg-primary",
				"text-primary-foreground",
				'type="button"',
				">保存<",
			],
			absent: ["border-border"],
		},
		{
			name: "secondary variant",
			props: { variant: "secondary", children: "キャンセル" },
			contains: ["border-border", "bg-background", ">キャンセル<"],
			absent: ["bg-primary"],
		},
		{
			name: "danger variant uses the failure colour and not the primary colour",
			props: { variant: "danger", children: "削除" },
			contains: ["bg-danger", "text-background", ">削除<"],
			absent: ["bg-primary"],
		},
		{
			name: "explicit submit type is kept",
			props: { type: "submit", children: "送信" },
			contains: ['type="submit"'],
			absent: ['type="button"'],
		},
		{
			name: "extra className is appended",
			props: { className: "w-full", children: "次へ" },
			contains: ["w-full"],
			absent: [],
		},
	])("renders $name", ({ props, contains, absent }) => {
		const markup = renderToStaticMarkup(<Button {...props} />);
		for (const expected of contains) {
			expect(markup).toContain(expected);
		}
		for (const unexpected of absent) {
			expect(markup).not.toContain(unexpected);
		}
	});
});
