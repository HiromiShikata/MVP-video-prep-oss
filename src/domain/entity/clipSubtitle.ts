import { type DomainResult, fail, succeed } from "../result";

export type ClipSubtitleDraft = {
	id: string;
	clipCandidateId: string;
	status: "draft" | "confirmed";
};

export type ClipSubtitleLine = {
	id: string;
	subtitleDraftId: string;
	startMs: number;
	endMs: number;
	text: string;
};

export type SubtitleLineInput = Pick<
	ClipSubtitleLine,
	"startMs" | "endMs" | "text"
>;

export type SubtitleLineError = {
	lineIndex: number;
	reason:
		| "not_finite"
		| "start_negative"
		| "end_not_after_start"
		| "text_empty"
		| "out_of_order"
		| "overlap";
};

export const validateSubtitleLines = (
	lines: readonly SubtitleLineInput[],
): DomainResult<
	readonly SubtitleLineInput[],
	{ errors: readonly SubtitleLineError[] }
> => {
	const errors: SubtitleLineError[] = [];
	let previous: SubtitleLineInput | null = null;
	lines.forEach((line, index) => {
		const lineIndex = index + 1;
		if (!Number.isFinite(line.startMs) || !Number.isFinite(line.endMs)) {
			errors.push({ lineIndex, reason: "not_finite" });
			previous = line;
			return;
		}
		if (line.startMs < 0) {
			errors.push({ lineIndex, reason: "start_negative" });
		}
		if (line.endMs <= line.startMs) {
			errors.push({ lineIndex, reason: "end_not_after_start" });
		}
		if (line.text.trim() === "") {
			errors.push({ lineIndex, reason: "text_empty" });
		}
		if (previous !== null) {
			if (line.startMs < previous.startMs) {
				errors.push({ lineIndex, reason: "out_of_order" });
			} else if (line.startMs < previous.endMs) {
				errors.push({ lineIndex, reason: "overlap" });
			}
		}
		previous = line;
	});
	return errors.length > 0 ? fail({ errors }) : succeed(lines);
};
