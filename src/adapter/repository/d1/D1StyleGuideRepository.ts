import type { StyleGuideRepository } from "../../../domain/usecase/adapter-interface/repository/StyleGuideRepository";
import type { StyleGuide } from "../../../domain/entity/styleGuide";
import type { StyleGuideRule } from "../../../domain/entity/styleGuideRule";
import type { StyleGuideReferenceVideo } from "../../../domain/entity/styleGuideReferenceVideo";
export class D1StyleGuideRepository implements StyleGuideRepository {
	constructor(private readonly db: D1Database) {}
	private guide(r: Record<string, unknown>): StyleGuide {
		return {
			id: String(r.id),
			tenantId: String(r.tenant_id),
			name: String(r.name),
			updatedAt: String(r.updated_at),
		};
	}
	private rule(r: Record<string, unknown>): StyleGuideRule {
		return {
			id: String(r.id),
			styleGuideId: String(r.style_guide_id),
			status: r.status as StyleGuideRule["status"],
			value: JSON.parse(String(r.value_json)),
		};
	}
	private video(r: Record<string, unknown>): StyleGuideReferenceVideo {
		return {
			id: String(r.id),
			styleGuideId: String(r.style_guide_id),
			fileKey: String(r.file_key),
			durationSeconds: Number(r.duration_seconds),
			kind: r.kind as "finished",
		};
	}
	async findById(t: string, id: string) {
		const r = await this.db
			.prepare("SELECT * FROM style_guides WHERE tenant_id=? AND id=?")
			.bind(t, id)
			.first<Record<string, unknown>>();
		return r ? this.guide(r) : null;
	}
	async findAll(t: string) {
		const r = await this.db
			.prepare("SELECT * FROM style_guides WHERE tenant_id=? ORDER BY id")
			.bind(t)
			.all<Record<string, unknown>>();
		return r.results.map((x) => this.guide(x));
	}
	async findRules(id: string) {
		const r = await this.db
			.prepare(
				"SELECT * FROM style_guide_rules WHERE style_guide_id=? ORDER BY id",
			)
			.bind(id)
			.all<Record<string, unknown>>();
		return r.results.map((x) => this.rule(x));
	}
	async findRule(g: string, id: string) {
		const r = await this.db
			.prepare(
				"SELECT * FROM style_guide_rules WHERE style_guide_id=? AND id=?",
			)
			.bind(g, id)
			.first<Record<string, unknown>>();
		return r ? this.rule(r) : null;
	}
	async save(g: StyleGuide) {
		await this.db
			.prepare("INSERT OR REPLACE INTO style_guides VALUES (?,?,?,?)")
			.bind(g.id, g.tenantId, g.name, g.updatedAt)
			.run();
	}
	async saveRule(r: StyleGuideRule) {
		await this.db
			.prepare("INSERT OR REPLACE INTO style_guide_rules VALUES (?,?,?,?)")
			.bind(r.id, r.styleGuideId, r.status, JSON.stringify(r.value))
			.run();
	}
	async saveReferenceVideo(v: StyleGuideReferenceVideo) {
		await this.db
			.prepare(
				"INSERT OR REPLACE INTO style_guide_reference_videos VALUES (?,?,?,?,?)",
			)
			.bind(v.id, v.styleGuideId, v.fileKey, v.durationSeconds, v.kind)
			.run();
	}
	async findReferenceVideos(g: string) {
		const r = await this.db
			.prepare(
				"SELECT * FROM style_guide_reference_videos WHERE style_guide_id=? ORDER BY id",
			)
			.bind(g)
			.all<Record<string, unknown>>();
		return r.results.map((x) => this.video(x));
	}
	async findReferenceVideo(g: string, id: string) {
		const r = await this.db
			.prepare(
				"SELECT * FROM style_guide_reference_videos WHERE style_guide_id=? AND id=?",
			)
			.bind(g, id)
			.first<Record<string, unknown>>();
		return r ? this.video(r) : null;
	}
}
