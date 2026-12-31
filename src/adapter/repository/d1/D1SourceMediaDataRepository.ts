import type { SourceMediaDataRepository } from "../../../domain/usecase/adapter-interface/repository/SourceMediaDataRepository";

const candidateIdsOf =
	"SELECT id FROM clip_candidates WHERE tenant_id=? AND source_media_id=?";
const draftIdsOf = `SELECT id FROM clip_subtitle_drafts WHERE clip_candidate_id IN (${candidateIdsOf})`;

export class D1SourceMediaDataRepository implements SourceMediaDataRepository {
	constructor(private readonly db: D1Database) {}

	async listStoredFileKeys(
		tenantId: string,
		sourceMediaId: string,
	): Promise<readonly string[]> {
		const result = await this.db
			.prepare(
				`SELECT file_key AS file_key FROM source_media_audio_chunks WHERE tenant_id=? AND source_media_id=?
				UNION ALL SELECT file_key FROM source_media_frames WHERE tenant_id=? AND source_media_id=?
				UNION ALL SELECT file_key FROM clip_export_jobs WHERE tenant_id=? AND source_media_id=? AND file_key IS NOT NULL`,
			)
			.bind(
				tenantId,
				sourceMediaId,
				tenantId,
				sourceMediaId,
				tenantId,
				sourceMediaId,
			)
			.all<Record<string, unknown>>();
		return result.results.map((row) => String(row.file_key));
	}

	async deleteStoredRows(
		tenantId: string,
		sourceMediaId: string,
	): Promise<void> {
		await this.db.batch([
			this.db
				.prepare(
					`DELETE FROM clip_subtitle_lines WHERE subtitle_draft_id IN (${draftIdsOf})`,
				)
				.bind(tenantId, sourceMediaId),
			this.db
				.prepare(
					`DELETE FROM clip_subtitle_drafts WHERE clip_candidate_id IN (${candidateIdsOf})`,
				)
				.bind(tenantId, sourceMediaId),
			this.db
				.prepare(
					`DELETE FROM clip_candidate_checks WHERE tenant_id=? AND clip_candidate_id IN (${candidateIdsOf})`,
				)
				.bind(tenantId, tenantId, sourceMediaId),
			this.db
				.prepare(
					`DELETE FROM clip_check_runs WHERE tenant_id=? AND clip_candidate_id IN (${candidateIdsOf})`,
				)
				.bind(tenantId, tenantId, sourceMediaId),
			this.db
				.prepare(
					"DELETE FROM clip_candidates WHERE tenant_id=? AND source_media_id=?",
				)
				.bind(tenantId, sourceMediaId),
			this.db
				.prepare(
					"DELETE FROM clip_generation_windows WHERE tenant_id=? AND source_media_id=?",
				)
				.bind(tenantId, sourceMediaId),
			this.db
				.prepare(
					"DELETE FROM transcript_segments WHERE tenant_id=? AND source_media_id=?",
				)
				.bind(tenantId, sourceMediaId),
			this.db
				.prepare(
					"DELETE FROM source_media_audio_chunks WHERE tenant_id=? AND source_media_id=?",
				)
				.bind(tenantId, sourceMediaId),
			this.db
				.prepare(
					"DELETE FROM source_media_frames WHERE tenant_id=? AND source_media_id=?",
				)
				.bind(tenantId, sourceMediaId),
			this.db
				.prepare(
					"DELETE FROM clip_export_jobs WHERE tenant_id=? AND source_media_id=?",
				)
				.bind(tenantId, sourceMediaId),
			this.db
				.prepare(
					"DELETE FROM source_media_upload_sessions WHERE tenant_id=? AND source_media_id=?",
				)
				.bind(tenantId, sourceMediaId),
		]);
	}
}
