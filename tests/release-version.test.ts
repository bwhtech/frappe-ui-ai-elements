import { describe, expect, it } from "vitest";
import { classifyCommit, computeNextVersion } from "../scripts/release-version.ts";

describe("classifyCommit", () => {
	it("classifies feat commits as minor", () => {
		expect(classifyCommit({ subject: "feat: add diff viewer" })).toBe("minor");
		expect(classifyCommit({ subject: "feat(response): stream vnodes" })).toBe("minor");
	});

	it("classifies fix, perf, revert, and unprefixed commits as patch", () => {
		expect(classifyCommit({ subject: "fix: keep scroll position" })).toBe("patch");
		expect(classifyCommit({ subject: "fix(a11y): label buttons" })).toBe("patch");
		expect(classifyCommit({ subject: "perf(markdown): cache tokens" })).toBe("patch");
		expect(classifyCommit({ subject: "revert: undo cache change" })).toBe("patch");
		expect(classifyCommit({ subject: "Work in Safari 15 without toSorted()" })).toBe("patch");
	});

	it("ignores non-release commits and release commits", () => {
		for (const subject of [
			"docs: update CONTRIBUTING",
			"test(response): cover tables",
			"chore: bump devDependencies",
			"ci: run checks on develop",
			"build: tweak vite config",
			"style: format files",
			"refactor(tool): simplify helper",
			"Release v1.8.0",
			"",
		]) {
			expect(classifyCommit({ subject })).toBe("none");
		}
	});

	it("detects breaking changes in subject or body", () => {
		expect(classifyCommit({ subject: "feat!: drop Vue 3.4" })).toBe("breaking");
		expect(classifyCommit({ subject: "refactor(tool)!: rename prop" })).toBe("breaking");
		expect(classifyCommit({ subject: "feat: new API", body: "Some details\n\nBREAKING CHANGE: removes old prop" })).toBe("breaking");
		expect(classifyCommit({ subject: "fix: align types", body: "BREAKING-CHANGE: narrows return type" })).toBe("breaking");
	});
});

describe("computeNextVersion", () => {
	it("returns none when only non-release commits exist", () => {
		expect(computeNextVersion("1.8.0", [{ subject: "docs: explain branches" }, { subject: "test: add coverage" }])).toEqual({
			bump: "none",
			version: null,
		});
	});

	it("bumps patch for fixes and unprefixed commits", () => {
		expect(computeNextVersion("1.8.0", [{ subject: "docs: note" }, { subject: "fix: scroll jump" }])).toEqual({
			bump: "patch",
			version: "1.8.1",
		});
	});

	it("bumps minor and resets patch when any feat is present", () => {
		expect(computeNextVersion("1.8.3", [{ subject: "fix: scroll jump" }, { subject: "feat(link): check external links" }])).toEqual({
			bump: "minor",
			version: "1.9.0",
		});
	});

	it("stops on breaking changes regardless of other commits", () => {
		expect(
			computeNextVersion("1.8.0", [{ subject: "fix: minor tweak" }, { subject: "feat!: remove legacy export" }, { subject: "feat: add new helper" }]),
		).toEqual({
			bump: "breaking",
			version: null,
		});
	});

	it("rejects non-stable current versions", () => {
		expect(() => computeNextVersion("1.8.0-beta.0", [{ subject: "fix: something" }])).toThrow();
	});
});
