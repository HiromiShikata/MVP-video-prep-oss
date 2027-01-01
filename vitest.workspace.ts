import { defineWorkspace } from "vitest/config";

const workersRuntimeTests = [
	"scripts/createFirstSuperAdmin.test.ts",
	"src/adapter/entry-points/api/clipRoutes.contract.test.ts",
	"src/adapter/entry-points/api/clipRoutes.test.ts",
	"src/adapter/entry-points/api/contentRoutes.test.ts",
	"src/adapter/entry-points/api/rest/apiRoutes.test.ts",
	"src/adapter/entry-points/api/rest/identityFlow.test.ts",
	"src/adapter/entry-points/api/rest/invitationSessionFlow.test.ts",
	"src/adapter/entry-points/api/rest/partBShapes.test.ts",
	"src/adapter/entry-points/api/rest/tenantManagementRoutes.test.ts",
	"src/adapter/external/queue/queueRoundTrip.test.ts",
	"src/adapter/external/r2/R2FileStorage.test.ts",
	"src/adapter/external/workersAi/referenceVideoPorts.test.ts",
	"src/adapter/repository/d1/D1ClipRepositories.test.ts",
	"src/adapter/repository/d1/D1ClipRepositories.acceptance.test.ts",
	"src/adapter/repository/d1/D1ClipRetention.test.ts",
	"src/adapter/repository/d1/d1IdentityRepositories.test.ts",
	"src/adapter/repository/d1/D1SignInAttemptRepository.test.ts",
	"src/adapter/repository/d1/D1TranscriptionUsageRepository.test.ts",
	"src/adapter/repository/d1/D1SourceMediaRepository.test.ts",
	"src/adapter/repository/d1/D1StaleProcessingRepository.test.ts",
	"src/adapter/repository/d1/D1StyleGuideRepository.test.ts",
	"src/adapter/repository/d1/D1TenantRepository.test.ts",
	"src/worker/clipRoutes.acceptance.test.ts",
	"src/worker/clipRoutes.worker.test.ts",
	"src/worker/clipUseCases.acceptance.test.ts",
	"src/worker/retention.acceptance.test.ts",
	"src/worker/contentRoutes.worker.test.ts",
];

const shared = {
	environment: "node",
	passWithNoTests: false,
	testTimeout: 60000,
	hookTimeout: 60000,
};

export default defineWorkspace([
	{
		test: {
			...shared,
			name: "workers-runtime",
			include: workersRuntimeTests,
		},
	},
	{
		test: {
			...shared,
			name: "unit",
			include: [
				"src/**/*.test.ts",
				"web/src/**/*.test.{ts,tsx}",
				"scripts/**/*.test.ts",
				"e2e/capture/**/*.test.ts",
			],
			exclude: [...workersRuntimeTests, "**/node_modules/**"],
		},
	},
]);
