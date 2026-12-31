import {
	type ClipRange,
	type ClipRangeError,
	validateClipRange,
} from "../../../../../src/domain/entity/clipCandidate";
import { parseClipSeconds } from "../../../format/timecode";

/** The start and end as the user typed them, in `HH:MM:SS`. */
export type ClipRangeText = {
	startText: string;
	endText: string;
};

export type ClipRangeTextResult =
	{ ok: true; range: ClipRange } | { ok: false; message: string };

const rangeErrorMessage: Record<ClipRangeError["reason"], string> = {
	start_negative: "開始は 00:00:00 以上にします。",
	end_not_after_start: "終了は開始より後にします。",
	end_beyond_source: "終了は素材の長さ以内にします。",
	not_finite: "時間は数字で入力します。",
};

/** Turns the typed start and end into a range that the domain accepts. */
export const parseClipRangeText = (
	text: ClipRangeText,
	sourceDurationSeconds: number,
): ClipRangeTextResult => {
	const startSeconds = parseClipSeconds(text.startText);
	if (startSeconds === null) {
		return { ok: false, message: "開始は 00:00:00 の形で入力します。" };
	}
	const endSeconds = parseClipSeconds(text.endText);
	if (endSeconds === null) {
		return { ok: false, message: "終了は 00:00:00 の形で入力します。" };
	}
	const valid = validateClipRange(
		{ startSeconds, endSeconds },
		sourceDurationSeconds,
	);
	return valid.ok
		? { ok: true, range: valid.value }
		: { ok: false, message: rangeErrorMessage[valid.error.reason] };
};
