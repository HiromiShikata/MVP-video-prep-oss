import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { StatusBadge, type StatusTone } from "./StatusBadge";

describe("StatusBadge", () => {
	it.each<{ tone: StatusTone; background: string; text: string }>([
		{
			tone: "success",
			background: "bg-success-background",
			text: "text-success",
		},
		{
			tone: "pending",
			background: "bg-pending-background",
			text: "text-pending",
		},
		{ tone: "fix", background: "bg-fix", text: "text-fix-foreground" },
		{ tone: "danger", background: "bg-danger-background", text: "text-danger" },
		{ tone: "neutral", background: "bg-muted", text: "text-muted-foreground" },
	])(
		"$tone uses the palette pair and shows the label with its icon",
		({ tone, background, text }) => {
			const markup = renderToStaticMarkup(
				<StatusBadge tone={tone} label="状態" />,
			);
			expect(markup).toContain(background);
			expect(markup).toContain(text);
			expect(markup).toContain("状態");
			expect(markup).toContain("<svg");
			expect(markup).toContain('aria-hidden="true"');
		},
	);
});
