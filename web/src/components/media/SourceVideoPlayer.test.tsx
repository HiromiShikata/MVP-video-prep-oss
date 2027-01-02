import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SourceVideoPlayer } from "./SourceVideoPlayer";

describe("SourceVideoPlayer markup", () => {
	it.each<{
		name: string;
		props: Parameters<typeof SourceVideoPlayer>[0];
		contains: ReadonlyArray<string>;
		absent: ReadonlyArray<string>;
	}>([
		{
			name: "plays the registered video with controls and no overlay",
			props: {
				src: "/api/tenants/t1/source-media/m1/content",
				label: "元の動画",
				playback: null,
			},
			contains: [
				"<video",
				'src="/api/tenants/t1/source-media/m1/content"',
				"controls",
				'aria-label="元の動画"',
				"00:00:00 / 00:00:00",
			],
			absent: ['role="alert"', "drop-shadow"],
		},
		{
			name: "draws the subtitle once: the overlay shows it and the browser captions stay hidden",
			props: {
				src: "/video",
				label: "動画",
				playback: null,
				cues: [{ startSeconds: 0, endSeconds: 2, text: "Line" }],
				subtitlePosition: "top",
			},
			contains: [
				"drop-shadow",
				">Line<",
				'kind="captions"',
				"::cue]:invisible",
			],
			absent: ['role="alert"'],
		},
		{
			name: "a bottom subtitle sits above the player's control bar",
			props: {
				src: "/video",
				label: "動画",
				playback: null,
				cues: [{ startSeconds: 0, endSeconds: 2, text: "Line" }],
				subtitlePosition: "bottom",
			},
			contains: ["bottom-14", "drop-shadow", ">Line<"],
			absent: ["bottom-3"],
		},
	])("$name", ({ props, contains, absent }) => {
		const html = renderToStaticMarkup(<SourceVideoPlayer {...props} />);
		for (const text of contains) {
			expect(html).toContain(text);
		}
		for (const text of absent) {
			expect(html).not.toContain(text);
		}
	});
});
