import { Octokit } from "@octokit/rest";
import { serializeCanonicalBoard, toFrameboardFilename } from "../shared/fileFormat.js";
import type { BoardDocument } from "../shared/schema.js";

export interface GitHubSyncInput {
  repo: string; // "owner/repo"
  baseBranch: string;
  filePath: string;
  token: string;
  boardDoc: BoardDocument;
  boardVersion: number;
  autoPr: boolean;
  commitMessage?: string;
  branchName?: string;
  prTitle?: string;
}

export interface GitHubSyncResult {
  branch: string;
  commitSha: string;
  filePath: string;
  prUrl: string | null;
  repoUrl: string;
}

export function parseRepoSlug(repo: string): { owner: string; name: string } {
  const m = repo.trim().match(/^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/);
  if (!m) {
    throw new Error(`Invalid GitHub repo "${repo}". Expected "owner/repo".`);
  }
  return { owner: m[1], name: m[2] };
}

function safeBranchSlug(boardTitle: string, version: number): string {
  const slug = boardTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32) || "board";
  return `frameboard/${slug}-v${version}`;
}

/**
 * Syncs a canonical *.frameboard.json snapshot to a public or private GitHub repo
 * via @octokit/rest Git Data API (no local .git clone required on disk).
 * Creates a safe feature branch and optional Pull Request by default so main is
 * never force-pushed.
 */
export async function pushBoardToGitHub(input: GitHubSyncInput): Promise<GitHubSyncResult> {
  const { owner, name } = parseRepoSlug(input.repo);
  const octokit = new Octokit({ auth: input.token });
  const content = serializeCanonicalBoard(input.boardDoc, {
    includeSchema: true,
    omitRuntime: true,
  });
  const filePath = (
    input.filePath.trim() ||
    `boards/${toFrameboardFilename(input.boardDoc.title, "json", input.boardDoc.id)}`
  ).replace(/^\/+/, "");
  const branch = (input.branchName?.trim() || safeBranchSlug(input.boardDoc.title, input.boardVersion))
    .replace(/[^A-Za-z0-9/_.-]/g, "-");

  // 1. Read base branch HEAD commit & tree SHA.
  const baseRef = await octokit.rest.git.getRef({
    owner,
    repo: name,
    ref: `heads/${input.baseBranch}`,
  });
  const baseCommitSha = baseRef.data.object.sha;
  const baseCommit = await octokit.rest.git.getCommit({
    owner,
    repo: name,
    commit_sha: baseCommitSha,
  });

  // 2. Determine target branch parent (create branch if different from baseBranch and absent).
  let parentSha = baseCommitSha;
  let treeBaseSha = baseCommit.data.tree.sha;
  if (branch !== input.baseBranch) {
    let refFound = false;
    try {
      const existingRef = await octokit.rest.git.getRef({
        owner,
        repo: name,
        ref: `heads/${branch}`,
      });
      if (!Array.isArray(existingRef.data) && existingRef.data?.object?.sha) {
        refFound = true;
        parentSha = existingRef.data.object.sha;
        const existingCommit = await octokit.rest.git.getCommit({
          owner,
          repo: name,
          commit_sha: parentSha,
        });
        treeBaseSha = existingCommit.data.tree.sha;
      }
    } catch (err) {
      const status = (err as { status?: number } | null)?.status;
      if (status !== 404) {
        throw err;
      }
    }
    if (!refFound) {
      await octokit.rest.git.createRef({
        owner,
        repo: name,
        ref: `refs/heads/${branch}`,
        sha: baseCommitSha,
      });
    }
  }

  // 3. Create blob -> tree -> commit -> updateRef atomically.
  const blob = await octokit.rest.git.createBlob({
    owner,
    repo: name,
    content,
    encoding: "utf-8",
  });
  const tree = await octokit.rest.git.createTree({
    owner,
    repo: name,
    base_tree: treeBaseSha,
    tree: [{ path: filePath, mode: "100644", type: "blob", sha: blob.data.sha }],
  });
  const commit = await octokit.rest.git.createCommit({
    owner,
    repo: name,
    message:
      input.commitMessage?.trim() ||
      `chore(frameboard): sync ${input.boardDoc.title} (v${input.boardVersion})`,
    tree: tree.data.sha,
    parents: [parentSha],
  });
  await octokit.rest.git.updateRef({
    owner,
    repo: name,
    ref: `heads/${branch}`,
    sha: commit.data.sha,
    force: false,
  });

  // 4. Optional Pull Request when pushing to a feature branch.
  let prUrl: string | null = null;
  if (input.autoPr && branch !== input.baseBranch) {
    try {
      const existingPrs = await octokit.rest.pulls.list({
        owner,
        repo: name,
        head: `${owner}:${branch}`,
        base: input.baseBranch,
        state: "open",
      });
      if (existingPrs.data.length > 0) {
        prUrl = existingPrs.data[0].html_url;
      } else {
        const pr = await octokit.rest.pulls.create({
          owner,
          repo: name,
          head: branch,
          base: input.baseBranch,
          title:
            input.prTitle?.trim() ||
            `Frameboard: ${input.boardDoc.title} (v${input.boardVersion})`,
          body: `Synced canonical Frameboard file \`${filePath}\` from board \`${input.boardDoc.id}\` (version \`v${input.boardVersion}\`).`,
        });
        prUrl = pr.data.html_url;
      }
    } catch (err) {
      const baseMsg = err instanceof Error ? err.message : "PR creation failed.";
      const partialErr = new Error(
        `Commit ${commit.data.sha.slice(0, 7)} pushed to ${branch}, but PR step failed: ${baseMsg}`,
      ) as Error & { commitSha?: string; branch?: string };
      partialErr.commitSha = commit.data.sha;
      partialErr.branch = branch;
      throw partialErr;
    }
  }

  return {
    branch,
    commitSha: commit.data.sha,
    filePath,
    prUrl,
    repoUrl: `https://github.com/${owner}/${name}`,
  };
}
