import type { Timestamp } from "../../domain/entity/timestamp";
import type { Clock } from "../../domain/usecase/adapter-interface/external/Clock";

export class JavaScriptDateClock implements Clock {
	now(): Timestamp {
		return new Date().toISOString();
	}
}
