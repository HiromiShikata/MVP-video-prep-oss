import type {
	ClipCandidateCheck,
	CheckVerdict,
} from "../../../domain/entity/clipCandidateCheck";
import type { StyleGuideRule } from "../../../domain/entity/styleGuideRule";
import type { ClipCandidateCheckRepository } from "../../../domain/usecase/adapter-interface/repository/ClipCandidateCheckRepository";

export class D1ClipCandidateCheckRepository
	implements ClipCandidateCheckRepository
{
	constructor(private readonly db: D1Database) {}

	async replaceForStyleGuide(
		tenantId: string,
		clipCandidateId: string,
		styleGuideId: string,
		checks: readonly ClipCandidateCheck[],
	): Promise<void> {
		await this.db.batch([
			this.db
				.prepare(
					"DELETE FROM clip_candidate_checks WHERE tenant_id=? AND clip_candidate_id=? AND style_guide_id=?",
				)
				.bind(tenantId, clipCandidateId, styleGuideId),
			...checks.map((check) =>
				this.db
					.prepare("INSERT INTO clip_candidate_checks VALUES (?,?,?,?,?,?)")
					.bind(
						check.id,
						tenantId,
						check.clipCandidateId,
						check.styleGuideId,
						check.itemCode satisfies StyleGuideRule["value"]["itemCode"],
						check.verdict satisfies CheckVerdict,
					),
			),
		]);
	}

	async findByClipCandidate(
		tenantId: string,
		clipCandidateId: string,
	): Promise<readonly ClipCandidateCheck[]> {
		const result = await this.db
			.prepare(
				"SELECT * FROM clip_candidate_checks WHERE tenant_id=? AND clip_candidate_id=? ORDER BY style_guide_id, id",
			)
			.bind(tenantId, clipCandidateId)
			.all<Record<string, unknown>>();
		return result.results.map((row) => ({
			id: String(row.id),
			clipCandidateId: String(row.clip_candidate_id),
			styleGuideId: String(row.style_guide_id),
			itemCode: String(row.item_code) as ClipCandidateCheck["itemCode"],
			verdict: String(row.verdict) as CheckVerdict,
		}));
	}
}
