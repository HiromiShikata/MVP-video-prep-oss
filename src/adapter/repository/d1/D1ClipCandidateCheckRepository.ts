import type {
	CheckVerdict,
	ClipCheckRun,
	ClipCandidateCheck,
	ClipObservation,
} from "../../../domain/entity/clipCandidateCheck";
import type {
	StyleGuideRule,
	StyleRuleValue,
} from "../../../domain/entity/styleGuideRule";
import type { ClipCandidateCheckRepository } from "../../../domain/usecase/adapter-interface/repository/ClipCandidateCheckRepository";

export class D1ClipCandidateCheckRepository
	implements ClipCandidateCheckRepository
{
	constructor(private readonly db: D1Database) {}

	async replaceForClipCandidate(
		tenantId: string,
		clipCandidateId: string,
		run: ClipCheckRun,
	): Promise<void> {
		await this.db.batch([
			this.db
				.prepare(
					"DELETE FROM clip_candidate_checks WHERE tenant_id=? AND clip_candidate_id=?",
				)
				.bind(tenantId, clipCandidateId),
			this.db
				.prepare("DELETE FROM clip_check_runs WHERE clip_candidate_id=?")
				.bind(clipCandidateId),
			this.db
				.prepare(
					"INSERT INTO clip_check_runs (clip_candidate_id, tenant_id, style_guide_id, style_guide_name) VALUES (?,?,?,?)",
				)
				.bind(
					clipCandidateId,
					tenantId,
					run.styleGuide.id,
					run.styleGuide.name,
				),
			...run.items.map((item) =>
				this.db
					.prepare(
						"INSERT INTO clip_candidate_checks (id, tenant_id, clip_candidate_id, style_guide_id, item_code, verdict, rule_json, observation_json) VALUES (?,?,?,?,?,?,?,?)",
					)
					.bind(
						item.check.id,
						tenantId,
						item.check.clipCandidateId,
						item.check.styleGuideId,
						item.check.itemCode satisfies StyleGuideRule["value"]["itemCode"],
						item.check.verdict satisfies CheckVerdict,
						JSON.stringify(item.rule),
						JSON.stringify(item.observation),
					),
			),
		]);
	}

	async findRunByClipCandidate(
		tenantId: string,
		clipCandidateId: string,
	): Promise<ClipCheckRun | null> {
		const header = await this.db
			.prepare(
				"SELECT * FROM clip_check_runs WHERE tenant_id=? AND clip_candidate_id=?",
			)
			.bind(tenantId, clipCandidateId)
			.first<Record<string, unknown>>();
		if (!header) {
			return null;
		}
		const result = await this.db
			.prepare(
				"SELECT * FROM clip_candidate_checks WHERE tenant_id=? AND clip_candidate_id=? ORDER BY id",
			)
			.bind(tenantId, clipCandidateId)
			.all<Record<string, unknown>>();
		return {
			styleGuide: {
				id: String(header.style_guide_id),
				name: String(header.style_guide_name),
			},
			items: result.results.map((row) => ({
				check: {
					id: String(row.id),
					clipCandidateId: String(row.clip_candidate_id),
					styleGuideId: String(row.style_guide_id),
					itemCode: String(row.item_code) as ClipCandidateCheck["itemCode"],
					verdict: String(row.verdict) as CheckVerdict,
				},
				rule: JSON.parse(String(row.rule_json)) as StyleRuleValue | null,
				observation: JSON.parse(
					String(row.observation_json),
				) as ClipObservation,
			})),
		};
	}

	async countFixItemsBySourceMedia(
		tenantId: string,
	): Promise<ReadonlyMap<string, number>> {
		const result = await this.db
			.prepare(
				"SELECT c.source_media_id, COUNT(*) AS item_count FROM clip_candidate_checks k JOIN clip_candidates c ON c.id = k.clip_candidate_id AND c.tenant_id = k.tenant_id WHERE k.tenant_id=? AND k.verdict='fix' GROUP BY c.source_media_id",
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
