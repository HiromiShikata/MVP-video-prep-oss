import { describe, expect, it } from "vitest";
import {
	ApiError,
	type ApiClient,
	type ApiRequest,
} from "../../../../api/apiClient";
import { csvImportFailureOf, registerCsvImport } from "./useCsvImport";

const recordingClient = (
	requests: ApiRequest[],
	response: unknown,
): ApiClient => ({
	request: async <T>(request: ApiRequest) => {
		requests.push(request);
		return response as T;
	},
});

describe("registerCsvImport", () => {
	it("posts the kind and the file in one request, with no dry run", async () => {
		const requests: ApiRequest[] = [];
		const response = await registerCsvImport(
			"t1",
			"organizations",
			"name\nOrg B\n",
			recordingClient(requests, { import: { registeredCount: 1 } }),
		);
		expect(requests).toEqual([
			{
				method: "POST",
				path: "/api/tenants/t1/user-imports",
				body: { kind: "organizations", csv: "name\nOrg B\n" },
			},
		]);
		expect(response).toEqual({ import: { registeredCount: 1 } });
	});
});

describe("csvImportFailureOf", () => {
	it("lists the faulty rows of a 422 answer with their line numbers", () => {
		const error = new ApiError(422, "validation_failed", [
			{ lineNumber: 3, reason: "name_duplicated" },
		]);
		expect(csvImportFailureOf(error)).toEqual({
			status: "invalid",
			rows: [{ lineNumber: 3, reason: "name_duplicated" }],
		});
	});

	it("a network failure gives a message", () => {
		const error = new ApiError(0, "network_error");
		expect(csvImportFailureOf(error).status).toBe("failed");
	});
});
