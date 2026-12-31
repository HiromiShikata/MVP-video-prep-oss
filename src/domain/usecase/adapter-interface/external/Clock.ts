import type { Timestamp } from "../../../entity/timestamp";

export interface Clock {
	now(): Timestamp;
}
