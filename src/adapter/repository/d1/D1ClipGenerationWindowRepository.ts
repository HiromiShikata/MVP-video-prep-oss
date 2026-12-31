import type { ClipGenerationWindowRepository } from "../../../domain/usecase/adapter-interface/repository/ClipGenerationWindowRepository";

export class D1ClipGenerationWindowRepository
	implements ClipGenerationWindowRepository
{
	constructor(private readonly db: D1Database) {}

	async markDone(
		tenantId: string,
		sourceMediaId: string,
		windowIndex: number,
	): Promise<void> {
		await this.db
			.prepare("INSERT OR IGNORE INTO clip_generation_windows VALUES (?,?,?)")
			.bind(tenantId, sourceMediaId, windowIndex)
			.run();
	}

	async findDoneIndexes(
		tenantId: string,
		sourceMediaId: string,
	): Promise<readonly number[]> {
		const result = await this.db
			.prepare(
				"SELECT window_index FROM clip_generation_windows WHERE tenant_id=? AND source_media_id=? ORDER BY window_index",
			)
			.bind(tenantId, sourceMediaId)
			.all<Record<string, unknown>>();
		return result.results.map((row) => Number(row.window_index));
	}
}
