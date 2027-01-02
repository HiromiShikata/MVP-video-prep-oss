import type { ClipCandidate } from "../../../../../src/domain/entity/clipCandidate";
import type {
	ClipSubtitleDraft,
	ClipSubtitleLine,
	SubtitleLineInput,
} from "../../../../../src/domain/entity/clipSubtitle";

export type ClipSubtitlesResponse = {
	clipCandidate: ClipCandidate;
	draft: ClipSubtitleDraft | null;
	lines: ReadonlyArray<ClipSubtitleLine>;
};

export type ClipSubtitleSaveRequest = {
	lines: ReadonlyArray<SubtitleLineInput>;
};
