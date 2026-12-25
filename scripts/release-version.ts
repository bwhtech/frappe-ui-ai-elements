export type CommitEntry = {
	subject: string;
	body?: string;
};

export type VersionBump = "breaking" | "minor" | "patch" | "none";

export type NextVersionResult = {
	bump: VersionBump;
	version: string | null;
};

const RELEASE_COMMIT = /^Release v\d/i;
const CONVENTIONAL_HEADER = /^([a-z]+)(?:\([^)]+\))?(!)?:\s*/i;
const BREAKING_BODY = /^BREAKING[ -]CHANGE:/m;
const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/;
const NO_RELEASE_TYPES = new Set(["docs", "test", "chore", "ci", "build", "style", "refactor"]);

export function classifyCommit(commit: CommitEntry): VersionBump {
	const subject = commit.subject.trim();
	if (!subject || RELEASE_COMMIT.test(subject)) return "none";

	const match = CONVENTIONAL_HEADER.exec(subject);
	const body = commit.body ?? "";
	if (match?.[2] === "!" || BREAKING_BODY.test(body)) return "breaking";

	if (!match) return "patch";

	const type = match[1].toLowerCase();
	if (type === "feat") return "minor";
	if (NO_RELEASE_TYPES.has(type)) return "none";
	return "patch";
}

export function computeNextVersion(currentVersion: string, commits: CommitEntry[]): NextVersionResult {
	const parsed = SEMVER.exec(currentVersion);
	if (!parsed) {
		throw new Error(`Expected stable semver version (X.Y.Z), got "${currentVersion}"`);
	}

	let bump: VersionBump = "none";
	for (const commit of commits) {
		const candidate = classifyCommit(commit);
		if (candidate === "breaking") return { bump: "breaking", version: null };
		if (candidate === "minor") bump = "minor";
		else if (candidate === "patch" && bump === "none") bump = "patch";
	}

	if (bump === "none") return { bump: "none", version: null };

	const major = Number(parsed[1]);
	const minor = Number(parsed[2]);
	const patch = Number(parsed[3]);
	const version = bump === "minor" ? `${major}.${minor + 1}.0` : `${major}.${minor}.${patch + 1}`;
	return { bump, version };
}
