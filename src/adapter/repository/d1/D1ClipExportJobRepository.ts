import type {
	ClipExportFormat,
	ClipExportJob,
} from "../../../domain/entity/clipExportJob";
import type { ProcessingState } from "../../../domain/entity/processingState";
import type { ClipExportJobRepository } from "../../../domain/usecase/adapter-interface/repository/ClipExportJobRepository";

type ExportJobRow = {
	id: string;
	tenant_id: string;
	source_media_id: string;
	clip_candidate_id: string | null;
	format: ClipExportFormat;
	status_json: string;
	file_key: string | null;
};

const toJob = (row: ExportJobRow): ClipExportJob => ({
	id: row.id,
	tenantId: row.tenant_id,
	sourceMediaId: row.source_media_id,
	clipCandidateId: row.clip_candidate_id,
	format: row.format,
	status: JSON.parse(row.status_json) as ProcessingState,
	fileKey: row.file_key,
});

export class D1ClipExportJobRepository implements ClipExportJobRepository {
	constructor(private readonly db: D1Database) {}

	async save(job: ClipExportJob): Promise<void> {
		await this.db
			.prepare(
				"INSERT OR REPLACE INTO clip_export_jobs (id, tenant_id, source_media_id, clip_candidate_id, format, status_json, file_key) VALUES (?,?,?,?,?,?,?)",
			)
			.bind(
				job.id,
				job.tenantId,
				job.sourceMediaId,
				job.clipCandidateId,
				job.format,
				JSON.stringify(job.status),
				job.fileKey,
			)
			.run();
	}

	async findById(tenantId: string, id: string): Promise<ClipExportJob | null> {
		const row = await this.db
			.prepare("SELECT * FROM clip_export_jobs WHERE tenant_id=? AND id=?")
			.bind(tenantId, id)
			.first<ExportJobRow>();
		return row ? toJob(row) : null;
	}

	async findAll(tenantId: string): Promise<readonly ClipExportJob[]> {
		const result = await this.db
			.prepare(
				"SELECT * FROM clip_export_jobs WHERE tenant_id=? ORDER BY rowid DESC",
			)
			.bind(tenantId)
			.all<ExportJobRow>();
		return result.results.map(toJob);
	}
}
