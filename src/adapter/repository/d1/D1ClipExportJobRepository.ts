import type {
	ClipExportFormat,
	ClipExportJob,
} from "../../../domain/entity/clipExportJob";
import {
	decodeProcessingState,
	type ProcessingState,
} from "../../../domain/entity/processingState";
import type { Timestamp } from "../../../domain/entity/timestamp";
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

const toJob = (row: ExportJobRow, fileName: string): ClipExportJob => ({
	id: row.id,
	tenantId: row.tenant_id,
	sourceMediaId: row.source_media_id,
	clipCandidateId: row.clip_candidate_id,
	clipCandidateIds: [],
	format: row.format,
	status: decodeProcessingState(JSON.parse(row.status_json)) as ProcessingState,
	fileKey: row.file_key,
	fileName,
});

export class D1ClipExportJobRepository implements ClipExportJobRepository {
	constructor(private readonly db: D1Database) {}

	async save(job: ClipExportJob, createdAt?: Timestamp): Promise<void> {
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
		await this.db
			.prepare(
				"INSERT OR IGNORE INTO clip_export_job_names (tenant_id, export_job_id, file_name) VALUES (?,?,?)",
			)
			.bind(job.tenantId, job.id, job.fileName ?? "")
			.run();
		if (createdAt !== undefined) {
			await this.db
				.prepare(
					"INSERT OR IGNORE INTO clip_export_job_creations (tenant_id, export_job_id, created_at) VALUES (?,?,?)",
				)
				.bind(job.tenantId, job.id, createdAt)
				.run();
		}
		await this.db
			.prepare(
				"DELETE FROM clip_export_job_candidates WHERE tenant_id=? AND export_job_id=?",
			)
			.bind(job.tenantId, job.id)
			.run();
		if (job.clipCandidateIds && job.clipCandidateIds.length > 0) {
			await this.db.batch(
				job.clipCandidateIds.map((candidateId) =>
					this.db
						.prepare(
							"INSERT INTO clip_export_job_candidates (tenant_id, export_job_id, clip_candidate_id) VALUES (?,?,?)",
						)
						.bind(job.tenantId, job.id, candidateId),
				),
			);
		}
	}

	async findCreatedAt(tenantId: string, id: string): Promise<Timestamp | null> {
		const row = await this.db
			.prepare(
				"SELECT created_at FROM clip_export_job_creations WHERE tenant_id=? AND export_job_id=?",
			)
			.bind(tenantId, id)
			.first<{ created_at: Timestamp }>();
		return row?.created_at ?? null;
	}

	async findById(tenantId: string, id: string): Promise<ClipExportJob | null> {
		const row = await this.db
			.prepare("SELECT * FROM clip_export_jobs WHERE tenant_id=? AND id=?")
			.bind(tenantId, id)
			.first<ExportJobRow>();
		if (!row) return null;
		const candidates = await this.db
			.prepare(
				"SELECT clip_candidate_id FROM clip_export_job_candidates WHERE tenant_id=? AND export_job_id=? ORDER BY rowid",
			)
			.bind(tenantId, id)
			.all<{ clip_candidate_id: string }>();
		const name = await this.db
			.prepare(
				"SELECT file_name FROM clip_export_job_names WHERE tenant_id=? AND export_job_id=?",
			)
			.bind(tenantId, id)
			.first<{ file_name: string }>();
		return {
			...toJob(row, name?.file_name ?? ""),
			clipCandidateIds: candidates.results.map(
				(candidate) => candidate.clip_candidate_id,
			),
		};
	}

	async findAll(tenantId: string): Promise<readonly ClipExportJob[]> {
		const result = await this.db
			.prepare(
				"SELECT * FROM clip_export_jobs WHERE tenant_id=? ORDER BY rowid DESC",
			)
			.bind(tenantId)
			.all<ExportJobRow>();
		return Promise.all(
			result.results.map(async (row) => {
				const name = await this.db
					.prepare(
						"SELECT file_name FROM clip_export_job_names WHERE tenant_id=? AND export_job_id=?",
					)
					.bind(tenantId, row.id)
					.first<{ file_name: string }>();
				const job = toJob(row, name?.file_name ?? "");
				const candidates = await this.db
					.prepare(
						"SELECT clip_candidate_id FROM clip_export_job_candidates WHERE tenant_id=? AND export_job_id=? ORDER BY rowid",
					)
					.bind(tenantId, job.id)
					.all<{ clip_candidate_id: string }>();
				return {
					...job,
					clipCandidateIds: candidates.results.map(
						(candidate) => candidate.clip_candidate_id,
					),
				};
			}),
		);
	}
}
