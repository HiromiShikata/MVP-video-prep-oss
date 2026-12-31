import type { ClipExportJob } from "../../../domain/entity/clipExportJob";
import type { ClipExportJobRepository } from "../../../domain/usecase/adapter-interface/repository/ClipExportJobRepository";

export class D1ClipExportJobRepository implements ClipExportJobRepository {
	constructor(private readonly db: D1Database) {}

	async save(input: {
		job: ClipExportJob;
		sourceMediaId: string;
	}): Promise<void> {
		await this.db
			.prepare("INSERT OR REPLACE INTO clip_export_jobs VALUES (?,?,?,?,?,?)")
			.bind(
				input.job.id,
				input.job.tenantId,
				input.sourceMediaId,
				input.job.format,
				JSON.stringify(input.job.status),
				input.job.fileKey,
			)
			.run();
	}
}
