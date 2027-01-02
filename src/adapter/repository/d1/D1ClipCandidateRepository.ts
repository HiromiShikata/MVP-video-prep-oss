import type {
	ClipCandidate,
	ClipCandidateStatus,
} from "../../../domain/entity/clipCandidate";
import type { ClipCandidateRepository } from "../../../domain/usecase/adapter-interface/repository/ClipCandidateRepository";

const toCandidate = (row: Record<string, unknown>): ClipCandidate => ({
	id: String(row.id),
	sourceMediaId: String(row.source_media_id),
	startSeconds: Number(row.start_seconds),
	endSeconds: Number(row.end_seconds),
	title: String(row.title),
	reason: String(row.reason),
	status: String(row.status) as ClipCandidateStatus,
});

export class D1ClipCandidateRepository implements ClipCandidateRepository {
	constructor(private readonly db: D1Database) {}

	async findById(
		tenantId: string,
		clipCandidateId: string,
	): Promise<ClipCandidate | null> {
		const row = await this.db
			.prepare("SELECT * FROM clip_candidates WHERE tenant_id=? AND id=?")
			.bind(tenantId, clipCandidateId)
			.first<Record<string, unknown>>();
		return row ? toCandidate(row) : null;
	}

	async findBySourceMedia(
		tenantId: string,
		sourceMediaId: string,
	): Promise<readonly ClipCandidate[]> {
		const result = await this.db
			.prepare(
				"SELECT * FROM clip_candidates WHERE tenant_id=? AND source_media_id=? ORDER BY start_seconds, id",
			)
			.bind(tenantId, sourceMediaId)
			.all<Record<string, unknown>>();
		return result.results.map(toCandidate);
	}

	async insertIfAbsent(
		tenantId: string,
		clipCandidate: ClipCandidate,
	): Promise<boolean> {
		const result = await this.db
			.prepare("INSERT OR IGNORE INTO clip_candidates VALUES (?,?,?,?,?,?,?,?)")
			.bind(
				clipCandidate.id,
				tenantId,
				clipCandidate.sourceMediaId,
				clipCandidate.startSeconds,
				clipCandidate.endSeconds,
				clipCandidate.title,
				clipCandidate.reason,
				clipCandidate.status,
			)
			.run();
		return result.meta.changes > 0;
	}

	async save(tenantId: string, clipCandidate: ClipCandidate): Promise<void> {
		await this.db
			.prepare(
				"UPDATE clip_candidates SET start_seconds=?, end_seconds=?, title=?, reason=?, status=? WHERE tenant_id=? AND id=?",
			)
			.bind(
				clipCandidate.startSeconds,
				clipCandidate.endSeconds,
				clipCandidate.title,
				clipCandidate.reason,
				clipCandidate.status,
				tenantId,
				clipCandidate.id,
			)
			.run();
	}

	async countProposedBySourceMedia(
		tenantId: string,
	): Promise<ReadonlyMap<string, number>> {
		const result = await this.db
			.prepare(
				"SELECT source_media_id, COUNT(*) AS item_count FROM clip_candidates WHERE tenant_id=? AND status='proposed' GROUP BY source_media_id",
			)
			.bind(tenantId)
			.all<Record<string, unknown>>();
		return new Map(
			result.results.map((row) => [
				String(row.source_media_id),
				Number(row.item_count),
			]),
		);
	}
}
