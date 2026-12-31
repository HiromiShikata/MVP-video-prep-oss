import type {
	ClipSubtitleDraft,
	ClipSubtitleLine,
} from "../../../entity/clipSubtitle";

export type ClipSubtitleDraftWithLines = {
	tenantId: string;
	draft: ClipSubtitleDraft;
	lines: readonly ClipSubtitleLine[];
};

export interface ClipSubtitleDraftRepository {
	findByClipCandidate(
		tenantId: string,
		clipCandidateId: string,
	): Promise<ClipSubtitleDraftWithLines | null>;
	save(value: ClipSubtitleDraftWithLines): Promise<void>;
}
