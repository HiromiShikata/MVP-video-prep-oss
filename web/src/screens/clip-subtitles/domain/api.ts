import type { ClipCandidate } from "../../../../../src/domain/entity/clipCandidate";
import type {
	ClipSubtitleDraft,
	ClipSubtitleLine,
	SubtitleLineInput,
} from "../../../../../src/domain/entity/clipSubtitle";

/**
 * `GET /api/tenants/{tenantId}/clip-candidates/{id}/subtitles`. `draft` is
 * null until the draft is created; `lines` is empty in that case.
 */
export type ClipSubtitlesResponse = {
	clipCandidate: ClipCandidate;
	draft: ClipSubtitleDraft | null;
	lines: ReadonlyArray<ClipSubtitleLine>;
};

/** Body of `PATCH .../clip-candidates/{id}/subtitles`: the whole list, in order. */
export type ClipSubtitleSaveRequest = {
	lines: ReadonlyArray<SubtitleLineInput>;
};
