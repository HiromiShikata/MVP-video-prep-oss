import type {
	SourceMediaFrame,
	SourceMediaFrameRepository,
} from "../../../domain/usecase/adapter-interface/repository/SourceMediaFrameRepository";

export class D1SourceMediaFrameRepository
	implements SourceMediaFrameRepository
{
	constructor(private readonly db: D1Database) {}

	async save(frame: SourceMediaFrame): Promise<void> {
		await this.db
			.prepare("INSERT OR REPLACE INTO source_media_frames VALUES (?,?,?,?)")
			.bind(frame.tenantId, frame.sourceMediaId, frame.atSeconds, frame.fileKey)
			.run();
	}

	async findAll(
		tenantId: string,
		sourceMediaId: string,
	): Promise<readonly SourceMediaFrame[]> {
		const result = await this.db
			.prepare(
				"SELECT * FROM source_media_frames WHERE tenant_id=? AND source_media_id=? ORDER BY at_seconds",
			)
			.bind(tenantId, sourceMediaId)
			.all<Record<string, unknown>>();
		return result.results.map((row) => ({
			tenantId: String(row.tenant_id),
			sourceMediaId: String(row.source_media_id),
			atSeconds: Number(row.at_seconds),
			fileKey: String(row.file_key),
		}));
	}
}
