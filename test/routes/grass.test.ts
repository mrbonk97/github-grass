import { test } from "node:test";
import * as assert from "node:assert";
import Fastify from "fastify";
import grass from "../../src/routes/grass";
import {
  GithubContributionsError,
  type GrassCalendar,
} from "../../src/services/github-contributions";
import { build } from "../helper";

const calendar: GrassCalendar = {
  username: "octocat",
  name: "The Octocat",
  avatarUrl: "https://example.com/avatar.png",
  profileUrl: "https://github.com/octocat",
  from: "2026-01-01",
  to: "2026-01-02",
  totalContributions: 1,
  colors: ["#9be9a8"],
  weeks: [],
};

test("grass route is autoloaded at /grass", async (t) => {
  const app = await build(t);
  const response = await app.inject("/grass/-invalid");

  assert.equal(response.statusCode, 400);
  assert.equal(response.json().code, "INVALID_USERNAME");
});

test("returns a GitHub contribution calendar", async (t) => {
  const app = Fastify();
  t.after(() => void app.close());
  await app.register(grass, {
    githubClient: async ({ username, from, to }) => ({
      ...calendar,
      username,
      from,
      to,
    }),
  });

  const response = await app.inject("/octocat?from=2026-01-01&to=2026-01-02");

  assert.equal(response.statusCode, 200);
  assert.deepStrictEqual(response.json(), calendar);
});

test("rejects invalid usernames and date ranges", async (t) => {
  const app = Fastify();
  t.after(() => void app.close());
  await app.register(grass, { githubClient: async () => calendar });

  const usernameResponse = await app.inject("/-invalid");
  assert.equal(usernameResponse.statusCode, 400);
  assert.equal(usernameResponse.json().code, "INVALID_USERNAME");

  const dateResponse = await app.inject(
    "/octocat?from=2026-02-30&to=2026-03-01",
  );
  assert.equal(dateResponse.statusCode, 400);
  assert.equal(dateResponse.json().code, "INVALID_DATE");

  const rangeResponse = await app.inject(
    "/octocat?from=2024-01-01&to=2026-01-01",
  );
  assert.equal(rangeResponse.statusCode, 400);
  assert.equal(rangeResponse.json().code, "INVALID_DATE_RANGE");
});

test("maps GitHub client errors to HTTP responses", async (t) => {
  const app = Fastify();
  t.after(() => void app.close());
  await app.register(grass, {
    githubClient: async () => {
      throw new GithubContributionsError(
        "not found",
        404,
        "GITHUB_USER_NOT_FOUND",
      );
    },
  });

  const response = await app.inject("/missing");
  assert.equal(response.statusCode, 404);
  assert.deepStrictEqual(response.json(), {
    code: "GITHUB_USER_NOT_FOUND",
    message: "not found",
  });
});
