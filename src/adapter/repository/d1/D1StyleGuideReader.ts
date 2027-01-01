import type { StyleGuide } from "../../../domain/entity/styleGuide";
import type { StyleGuideRule } from "../../../domain/entity/styleGuideRule";

export class D1StyleGuideReader {
	constructor(private readonly db: D1Database) {}

	async findById(
		tenantId: string,
		styleGuideId: string,
	): Promise<StyleGuide | null> {
		const row = await this.db
			.prepare("SELECT * FROM style_guides WHERE tenant_id=? AND id=?")
			.bind(tenantId, styleGuideId)
			.first<Record<string, unknown>>();
		return row
			? {
					id: String(row.id),
					tenantId: String(row.tenant_id),
					name: String(row.name),
					updatedAt: String(row.updated_at),
				}
			: null;
	}

	async findRules(styleGuideId: string): Promise<readonly StyleGuideRule[]> {
		const result = await this.db
			.prepare(
				"SELECT * FROM style_guide_rules WHERE style_guide_id=? ORDER BY id",
			)
			.bind(styleGuideId)
			.all<Record<string, unknown>>();
		return result.results.map((row) => ({
			id: String(row.id),
			styleGuideId: String(row.style_guide_id),
			status: String(row.status) as StyleGuideRule["status"],
			value: JSON.parse(String(row.value_json)) as StyleGuideRule["value"],
		}));
	}
}
