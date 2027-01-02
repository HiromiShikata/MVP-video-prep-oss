import { partsWithSizes } from "../../../domain/entity/mediaUploadLimit";
import type {
	SourceMediaRepository,
	SourceMediaUploadSession,
} from "../../../domain/usecase/adapter-interface/repository/SourceMediaRepository";
import type { SourceMedia } from "../../../domain/entity/sourceMedia";
import type { Timestamp } from "../../../domain/entity/timestamp";
import { decodeProcessingState } from "../../../domain/entity/processingState";
export class D1SourceMediaRepository implements SourceMediaRepository {
	constructor(private readonly db: D1Database) {}
	private map(r: Record<string, unknown>): SourceMedia {
		return {
			id: String(r.id),
			tenantId: String(r.tenant_id),
			name: String(r.name),
			fileKey: String(r.file_key),
			durationSeconds: Number(r.duration_seconds),
			processingState: decodeProcessingState(
				JSON.parse(String(r.processing_state_json)),
			),
			rightsConfirmedAt: String(r.rights_confirmed_at),
			registeredByTenantUserId: String(r.registered_by_tenant_user_id),
			registeredAt: String(r.registered_at),
			retentionExpiresAt: String(r.retention_expires_at),
			...(r.content_type === null || r.content_type === undefined
				? {}
				: { contentType: String(r.content_type) }),
		};
	}
	async findById(t: string, id: string) {
		const r = await this.db
			.prepare("SELECT * FROM source_media WHERE tenant_id=? AND id=?")
			.bind(t, id)
			.first<Record<string, unknown>>();
		return r ? this.map(r) : null;
	}
	async findAll(t: string) {
		const r = await this.db
			.prepare("SELECT * FROM source_media WHERE tenant_id=? ORDER BY id")
			.bind(t)
			.all<Record<string, unknown>>();
		return r.results.map((x) => this.map(x));
	}
	async findExpired(now: Timestamp) {
		const r = await this.db
			.prepare("SELECT * FROM source_media WHERE retention_expires_at<=?")
			.bind(now)
			.all<Record<string, unknown>>();
		return r.results.map((x) => this.map(x));
	}
	async save(m: SourceMedia) {
		await this.db
			.prepare(
				"INSERT OR REPLACE INTO source_media VALUES (?,?,?,?,?,?,?,?,?,?,?)",
			)
			.bind(
				m.id,
				m.tenantId,
				m.name,
				m.fileKey,
				m.durationSeconds,
				JSON.stringify(m.processingState),
				m.rightsConfirmedAt,
				m.registeredByTenantUserId,
				m.registeredAt,
				m.retentionExpiresAt,
				m.contentType ?? null,
			)
			.run();
	}
	async delete(id: string) {
		await this.db.prepare("DELETE FROM source_media WHERE id=?").bind(id).run();
	}
	async findUploadSession(t: string, id: string) {
		const r = await this.db
			.prepare(
				"SELECT * FROM source_media_upload_sessions WHERE tenant_id=? AND source_media_id=?",
			)
			.bind(t, id)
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
	async saveUploadSession(t: string, id: string, s: SourceMediaUploadSession) {
		await this.db
			.prepare(
				"INSERT OR REPLACE INTO source_media_upload_sessions VALUES (?,?,?,?)",
			)
			.bind(t, id, s.storageUploadId, JSON.stringify(s.uploadedParts))
			.run();
	}
	async deleteUploadSession(t: string, id: string) {
		await this.db
			.prepare(
				"DELETE FROM source_media_upload_sessions WHERE tenant_id=? AND source_media_id=?",
			)
			.bind(t, id)
			.run();
	}
}
