import type {
	ClipSubtitleDraft,
	ClipSubtitleLine,
} from "../../../domain/entity/clipSubtitle";
import type {
	ClipSubtitleDraftRepository,
	ClipSubtitleDraftWithLines,
} from "../../../domain/usecase/adapter-interface/repository/ClipSubtitleDraftRepository";

export class D1ClipSubtitleDraftRepository
	implements ClipSubtitleDraftRepository
{
	constructor(private readonly db: D1Database) {}

	async findByClipCandidate(
		tenantId: string,
		clipCandidateId: string,
	): Promise<ClipSubtitleDraftWithLines | null> {
		const row = await this.db
			.prepare(
				"SELECT * FROM clip_subtitle_drafts WHERE tenant_id=? AND clip_candidate_id=?",
			)
			.bind(tenantId, clipCandidateId)
			.first<Record<string, unknown>>();
		if (!row) {
			return null;
		}
		const draft: ClipSubtitleDraft = {
			id: String(row.id),
			clipCandidateId: String(row.clip_candidate_id),
			status: String(row.status) as ClipSubtitleDraft["status"],
		};
		const lines = await this.db
			.prepare(
				"SELECT * FROM clip_subtitle_lines WHERE subtitle_draft_id=? ORDER BY line_index",
			)
			.bind(draft.id)
			.all<Record<string, unknown>>();
		return {
			tenantId,
			draft,
			lines: lines.results.map(
				(line): ClipSubtitleLine => ({
					id: String(line.id),
					subtitleDraftId: String(line.subtitle_draft_id),
					startMs: Number(line.start_ms),
					endMs: Number(line.end_ms),
					text: String(line.text),
				}),
			),
		};
	}

	async save(value: ClipSubtitleDraftWithLines): Promise<void> {
		const draftId = value.draft.id;
		await this.db.batch([
			this.db
				.prepare("INSERT OR REPLACE INTO clip_subtitle_drafts VALUES (?,?,?,?)")
				.bind(
					draftId,
					value.tenantId,
					value.draft.clipCandidateId,
					value.draft.status,
				),
			this.db
				.prepare("DELETE FROM clip_subtitle_lines WHERE subtitle_draft_id=?")
				.bind(draftId),
			...value.lines.map((line, index) =>
				this.db
					.prepare("INSERT INTO clip_subtitle_lines VALUES (?,?,?,?,?,?)")
					.bind(
						draftId,
						index + 1,
						line.id,
						line.startMs,
						line.endMs,
						line.text,
					),
			),
		]);
	}
}
