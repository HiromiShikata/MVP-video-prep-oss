import { defineWorkspace } from "vitest/config";

// Tests that start a Workers runtime (Miniflare or wrangler's platform proxy, which runs workerd).
// On a shared, loaded machine they reach the time limits, so the pre-push hook skips this group.
// `pnpm test` and the CI `unit-test` check still run it.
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
	"src/adapter/repository/d1/D1ClipRetention.test.ts",
	"src/adapter/repository/d1/d1IdentityRepositories.test.ts",
	"src/adapter/repository/d1/D1SignInAttemptRepository.test.ts",
	"src/adapter/repository/d1/D1TranscriptionUsageRepository.test.ts",
	"src/adapter/repository/d1/D1SourceMediaRepository.test.ts",
	"src/adapter/repository/d1/D1StaleProcessingRepository.test.ts",
	"src/adapter/repository/d1/D1StyleGuideRepository.test.ts",
	"src/adapter/repository/d1/D1TenantRepository.test.ts",
	"src/worker/clipRoutes.worker.test.ts",
	"src/worker/contentRoutes.worker.test.ts",
];

const shared = {
	environment: "node",
	passWithNoTests: false,
	// Repository and route tests start a local D1 and run PBKDF2 hashes, which are slow under parallel load.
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
