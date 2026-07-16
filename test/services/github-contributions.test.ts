import { test } from "node:test";
import * as assert from "node:assert";
import {
  fetchGithubContributions,
  GithubContributionsError,
} from "../../src/services/github-contributions";

test("requests and maps the GitHub contribution calendar", async () => {
  let request: { url: string; init?: RequestInit } | undefined;
  const fetchImpl: typeof fetch = async (input, init) => {
    request = { url: input.toString(), init };
    return new Response(
      JSON.stringify({
        data: {
          user: {
            login: "octocat",
            name: "The Octocat",
            avatarUrl: "https://example.com/avatar.png",
            url: "https://github.com/octocat",
            contributionsCollection: {
              contributionCalendar: {
                totalContributions: 2,
                colors: ["#9be9a8"],
                weeks: [{ firstDay: "2026-01-01", contributionDays: [] }],
              },
            },
          },
        },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  };

  const result = await fetchGithubContributions({
    username: "octocat",
    from: "2026-01-01",
    to: "2026-01-02",
    token: "test-token",
    fetchImpl,
  });

  assert.equal(request?.url, "https://api.github.com/graphql");
  assert.equal(
    new Headers(request?.init?.headers).get("authorization"),
    "Bearer test-token",
  );
  const body = JSON.parse(request?.init?.body as string);
  assert.deepStrictEqual(body.variables, {
    username: "octocat",
    from: "2026-01-01T00:00:00.000Z",
    to: "2026-01-02T23:59:59.999Z",
  });
  assert.equal(result.totalContributions, 2);
  assert.equal(result.weeks[0].firstDay, "2026-01-01");
});

test("requires a GitHub token", async () => {
  await assert.rejects(
    fetchGithubContributions({
      username: "octocat",
      from: "2026-01-01",
      to: "2026-01-02",
      token: "",
    }),
    (error: unknown) =>
      error instanceof GithubContributionsError &&
      error.statusCode === 503 &&
      error.code === "GITHUB_TOKEN_MISSING",
  );
});

test("reports a missing GitHub user", async () => {
  const fetchImpl: typeof fetch = async () =>
    new Response(JSON.stringify({ data: { user: null } }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });

  await assert.rejects(
    fetchGithubContributions({
      username: "missing",
      from: "2026-01-01",
      to: "2026-01-02",
      token: "test-token",
      fetchImpl,
    }),
    (error: unknown) =>
      error instanceof GithubContributionsError &&
      error.statusCode === 404 &&
      error.code === "GITHUB_USER_NOT_FOUND",
  );
});
