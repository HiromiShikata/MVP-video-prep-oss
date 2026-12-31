import type { IdGenerator } from "../../domain/usecase/adapter-interface/external/IdGenerator";

export class WebCryptoIdGenerator implements IdGenerator {
	generate(): string {
		return crypto.randomUUID();
	}
}
