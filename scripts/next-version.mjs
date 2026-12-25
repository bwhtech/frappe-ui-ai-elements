import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { computeNextVersion } from "./release-version.ts";

const STABLE_TAG = /^v\d+\.\d+\.\d+$/;
const FIELD_SEP = "\x1f";
const RECORD_SEP = "\x1e";

function git(args) {
	return execFileSync("git", args, { encoding: "utf8" }).trim();
}

function parseArgs(argv) {
	const options = { range: null, current: null, githubOutput: null };
	for (let i = 0; i < argv.length; i += 1) {
		const arg = argv[i];
		if (arg === "--range") options.range = argv[++i];
		else if (arg === "--current") options.current = argv[++i];
		else if (arg === "--github-output") options.githubOutput = argv[++i];
		else throw new Error(`Unknown argument: ${arg}`);
	}
	return options;
}

function findLastStableTag() {
	const output = git(["tag", "--merged", "HEAD", "--sort=-v:refname"]);
	if (!output) return null;
	for (const tag of output.split("\n")) {
		if (STABLE_TAG.test(tag)) return tag;
	}
	return null;
}

function readCommits(range) {
	const raw = git(["log", range, "--no-merges", `--format=%s${FIELD_SEP}%b${RECORD_SEP}`]);
	if (!raw) return [];
	return raw
		.split(RECORD_SEP)
		.map((record) => record.trim())
		.filter(Boolean)
		.map((record) => {
			const [subject = "", body = ""] = record.split(FIELD_SEP);
			return { subject, body };
		});
}

const options = parseArgs(process.argv.slice(2));
const lastTag = options.range ? null : findLastStableTag();
if (!options.range && !lastTag) {
	throw new Error("No stable vX.Y.Z tag reachable from HEAD. Fetch full git history (fetch-depth: 0).");
}

const range = options.range ?? `${lastTag}..HEAD`;
const currentVersion = options.current ?? JSON.parse(readFileSync("package.json", "utf8")).version;
const commits = readCommits(range);
const result = computeNextVersion(currentVersion, commits);

if (options.githubOutput) {
	appendFileSync(options.githubOutput, `bump=${result.bump}\nversion=${result.version ?? ""}\nlast_tag=${lastTag ?? ""}\n`);
}

process.stdout.write(`${JSON.stringify({ range, currentVersion, commitCount: commits.length, ...result })}\n`);
