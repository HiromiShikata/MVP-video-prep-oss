import { partsWithSizes } from "../../../domain/entity/mediaUploadLimit";
import type { StyleGuideRepository } from "../../../domain/usecase/adapter-interface/repository/StyleGuideRepository";
import type { StyleGuide } from "../../../domain/entity/styleGuide";
import type { StyleGuideRule } from "../../../domain/entity/styleGuideRule";
import type { StyleGuideReferenceVideo } from "../../../domain/entity/styleGuideReferenceVideo";
import type { SourceMediaUploadSession } from "../../../domain/usecase/adapter-interface/repository/StyleGuideRepository";
export class D1StyleGuideRepository implements StyleGuideRepository {
	constructor(private readonly db: D1Database) {}
	private guide(r: Record<string, unknown>): StyleGuide {
		return {
			id: String(r.id),
			tenantId: String(r.tenant_id),
			name: String(r.name),
			updatedAt: String(r.updated_at),
			createdByTenantUserId: String(r.created_by_tenant_user_id),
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
			fileName:
				r.file_name === null || r.file_name === undefined
					? null
					: String(r.file_name),
			...(r.content_type === null || r.content_type === undefined
				? {}
				: { contentType: String(r.content_type) }),
		} as StyleGuideReferenceVideo;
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
			.prepare(
				"INSERT OR REPLACE INTO style_guides (id,tenant_id,name,updated_at,created_by_tenant_user_id) VALUES (?,?,?,?,?)",
			)
			.bind(
				g.id,
				g.tenantId,
				g.name,
				g.updatedAt,
				g.createdByTenantUserId ?? "",
			)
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
				"INSERT OR REPLACE INTO style_guide_reference_videos (id,style_guide_id,file_key,duration_seconds,kind,created_by_tenant_user_id,content_type,file_name) VALUES (?,?,?,?,?,?,?,?)",
			)
			.bind(
				v.id,
				v.styleGuideId,
				v.fileKey,
				v.durationSeconds,
				v.kind,
				(v as StyleGuideReferenceVideo & { createdByTenantUserId?: string })
					.createdByTenantUserId ?? "",
				v.contentType ?? null,
				v.fileName ?? null,
			)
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
	async findReferenceVideoUploadSession(g: string, id: string) {
		const r = await this.db
			.prepare(
				"SELECT * FROM style_guide_reference_video_upload_sessions WHERE style_guide_id=? AND reference_video_id=?",
			)
			.bind(g, id)
			.first<Record<string, unknown>>();
		return r
			? {
					storageUploadId: String(r.storage_upload_id),
					uploadedParts: partsWithSizes(
						JSON.parse(String(r.uploaded_parts_json)),
					),
				}
			: null;
	}
	async saveReferenceVideoUploadSession(
		g: string,
		id: string,
		s: SourceMediaUploadSession,
	) {
		await this.db
			.prepare(
				"INSERT OR REPLACE INTO style_guide_reference_video_upload_sessions VALUES (?,?,?,?)",
			)
			.bind(g, id, s.storageUploadId, JSON.stringify(s.uploadedParts))
			.run();
	}
	async deleteReferenceVideoUploadSession(g: string, id: string) {
		await this.db
			.prepare(
				"DELETE FROM style_guide_reference_video_upload_sessions WHERE style_guide_id=? AND reference_video_id=?",
			)
			.bind(g, id)
			.run();
	}
	async deleteReferenceVideo(g: string, id: string) {
		await this.db
			.prepare(
				"DELETE FROM style_guide_reference_videos WHERE style_guide_id=? AND id=?",
			)
			.bind(g, id)
			.run();
	}
}
