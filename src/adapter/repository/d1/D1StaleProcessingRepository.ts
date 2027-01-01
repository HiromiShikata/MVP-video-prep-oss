import type {
	StaleProcessingCandidate,
	StaleProcessingRepository,
} from "../../../domain/usecase/adapter-interface/repository/StaleProcessingRepository";

export class D1StaleProcessingRepository implements StaleProcessingRepository {
	constructor(private readonly db: D1Database) {}

	async findStaleProcessing(
		queuedBeforeIso: string,
	): Promise<readonly StaleProcessingCandidate[]> {
		const result = await this.db
			.prepare(
				"SELECT tenant_id, id FROM source_media WHERE json_extract(processing_state_json, '$.kind') = 'processing' AND json_extract(processing_state_json, '$.queuedAt') < ?",
			)
			.bind(queuedBeforeIso)
			.all<{ tenant_id: string; id: string }>();
		return result.results.map((row) => ({
			tenantId: row.tenant_id,
			sourceMediaId: row.id,
		}));
	}
}
