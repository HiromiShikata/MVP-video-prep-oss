import { posix } from "node:path";

export type SourceFile = {
	path: string;
	source: string;
};

export type BoundaryViolation = {
	path: string;
	specifier: string;
	reason: string;
};

const domainDirectory = "src/domain/";
const presentationPathPatterns: ReadonlyArray<RegExp> = [
	/\/adapter\/presentation\//,
	/^web\/src\/components\//,
];
const repositoryPathPattern = /(^|\/)repository(\/|$)/;
const hookFileNamePattern = /^use[A-Z]/;

const importSpecifierPattern =
	/(?:import|export)\s[^'"`;]*?from\s*['"]([^'"]+)['"]|import\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g;

export function extractImportSpecifiers(source: string): ReadonlyArray<string> {
	const specifiers: string[] = [];
	for (const match of source.matchAll(importSpecifierPattern)) {
		const specifier = match[1] ?? match[2] ?? match[3];
		if (specifier !== undefined) {
			specifiers.push(specifier);
		}
	}
	return specifiers;
}

export function isDomainFile(path: string): boolean {
	return path.startsWith(domainDirectory);
}

export function isPresentationFile(path: string): boolean {
	return presentationPathPatterns.some((pattern) => pattern.test(path));
}

function resolveRelativeSpecifier(filePath: string, specifier: string): string {
	return posix.normalize(posix.join(posix.dirname(filePath), specifier));
}

function isHookModule(resolvedPath: string): boolean {
	const fileName = posix
		.basename(resolvedPath)
		.replace(/\.(ts|tsx|js|jsx)$/, "");
	return (
		hookFileNamePattern.test(fileName) ||
		repositoryPathPattern.test(resolvedPath)
	);
}

export function findBoundaryViolations(
	files: ReadonlyArray<SourceFile>,
): ReadonlyArray<BoundaryViolation> {
	const violations: BoundaryViolation[] = [];
	for (const file of files) {
		const domain = isDomainFile(file.path);
		const presentation = isPresentationFile(file.path);
		if (!domain && !presentation) {
			continue;
		}
		for (const specifier of extractImportSpecifiers(file.source)) {
			const isRelative = specifier.startsWith(".");
			if (domain) {
				if (!isRelative) {
					violations.push({
						path: file.path,
						specifier,
						reason: "domain file imports a package",
					});
					continue;
				}
				const resolved = resolveRelativeSpecifier(file.path, specifier);
				if (!resolved.startsWith(domainDirectory)) {
					violations.push({
						path: file.path,
						specifier,
						reason: "domain file imports outside src/domain",
					});
				}
				continue;
			}
			if (!isRelative) {
				continue;
			}
			const resolved = resolveRelativeSpecifier(file.path, specifier);
			if (isHookModule(resolved)) {
				violations.push({
					path: file.path,
					specifier,
					reason: "presentation file imports a hook or repository",
				});
			}
		}
	}
	return violations;
}
