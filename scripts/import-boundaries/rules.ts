import { posix } from "node:path";
import * as ts from "typescript";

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

export function extractImportSpecifiers(source: string): ReadonlyArray<string> {
	const sourceFile = ts.createSourceFile(
		"module.tsx",
		source,
		ts.ScriptTarget.Latest,
		true,
		ts.ScriptKind.TSX,
	);
	const specifiers: string[] = [];
	const visit = (node: ts.Node): void => {
		if (
			(ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
			node.moduleSpecifier !== undefined &&
			ts.isStringLiteral(node.moduleSpecifier)
		) {
			specifiers.push(node.moduleSpecifier.text);
		} else if (
			ts.isImportEqualsDeclaration(node) &&
			ts.isExternalModuleReference(node.moduleReference) &&
			ts.isStringLiteral(node.moduleReference.expression)
		) {
			specifiers.push(node.moduleReference.expression.text);
		} else if (
			ts.isCallExpression(node) &&
			node.expression.kind === ts.SyntaxKind.ImportKeyword &&
			node.arguments.length > 0 &&
			ts.isStringLiteral(node.arguments[0] as ts.Node)
		) {
			specifiers.push((node.arguments[0] as ts.StringLiteral).text);
		} else if (
			ts.isImportTypeNode(node) &&
			ts.isLiteralTypeNode(node.argument) &&
			ts.isStringLiteral(node.argument.literal)
		) {
			specifiers.push(node.argument.literal.text);
		}
		ts.forEachChild(node, visit);
	};
	visit(sourceFile);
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
