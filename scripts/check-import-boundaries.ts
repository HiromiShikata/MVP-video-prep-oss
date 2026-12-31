import { existsSync, readFileSync, readdirSync } from "node:fs";
import {
	findBoundaryViolations,
	type SourceFile,
} from "./import-boundaries/rules";

const checkedDirectories: ReadonlyArray<string> = ["src", "web/src"];

const listSourcePaths = (directory: string): ReadonlyArray<string> => {
	if (!existsSync(directory)) {
		return [];
	}
	return readdirSync(directory, { recursive: true, encoding: "utf8" })
		.map((entry) => `${directory}/${entry}`)
		.filter(
			(path) =>
				/\.(ts|tsx)$/.test(path) && !/\.(test|stories)\.(ts|tsx)$/.test(path),
		);
};

const files: SourceFile[] = checkedDirectories
	.flatMap(listSourcePaths)
	.map((path) => ({ path, source: readFileSync(path, "utf8") }));

const violations = findBoundaryViolations(files);

if (violations.length > 0) {
	for (const violation of violations) {
		console.error(
			`${violation.path}: ${violation.reason}: ${violation.specifier}`,
		);
	}
	process.exit(1);
}

if (files.length === 0) {
	console.error("No source files were found to check");
	process.exit(1);
}

console.log(`Import boundaries OK (${files.length} files checked)`);
