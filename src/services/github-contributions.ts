const GITHUB_GRAPHQL_URL = "https://api.github.com/graphql";

export type ContributionLevel =
  | "NONE"
  | "FIRST_QUARTILE"
  | "SECOND_QUARTILE"
  | "THIRD_QUARTILE"
  | "FOURTH_QUARTILE";

export interface ContributionDay {
  date: string;
  weekday: number;
  contributionCount: number;
  contributionLevel: ContributionLevel;
  color: string;
}

export interface ContributionWeek {
  firstDay: string;
  contributionDays: ContributionDay[];
}

export interface GrassCalendar {
  username: string;
  name: string | null;
  avatarUrl: string;
  profileUrl: string;
  from: string;
  to: string;
  totalContributions: number;
  colors: string[];
  weeks: ContributionWeek[];
}

interface GithubGraphqlResponse {
  data?: {
    user: null | {
      login: string;
      name: string | null;
      avatarUrl: string;
      url: string;
      contributionsCollection: {
        contributionCalendar: {
          totalContributions: number;
          colors: string[];
          weeks: ContributionWeek[];
        };
      };
    };
  };
  errors?: Array<{ message: string; type?: string }>;
  message?: string;
}

export class GithubContributionsError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly code: string,
  ) {
    super(message);
    this.name = "GithubContributionsError";
  }
}

const contributionQuery = `
  query Contributions($username: String!, $from: DateTime!, $to: DateTime!) {
    user(login: $username) {
      login
      name
      avatarUrl
      url
      contributionsCollection(from: $from, to: $to) {
        contributionCalendar {
          totalContributions
          colors
          weeks {
            firstDay
            contributionDays {
              date
              weekday
              contributionCount
              contributionLevel
              color
            }
          }
        }
      }
    }
  }
`;

export interface FetchGithubContributionsOptions {
  username: string;
  from: string;
  to: string;
  token?: string;
  apiUrl?: string;
  fetchImpl?: typeof fetch;
}

export async function fetchGithubContributions(
  options: FetchGithubContributionsOptions,
): Promise<GrassCalendar> {
  const token = options.token ?? process.env.GITHUB_TOKEN;

  if (token == null || token.trim() === "") {
    throw new GithubContributionsError(
      "GITHUB_TOKEN environment variable is not configured",
      503,
      "GITHUB_TOKEN_MISSING",
    );
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  let response: Response;

  try {
    response = await fetchImpl(options.apiUrl ?? GITHUB_GRAPHQL_URL, {
      method: "POST",
      headers: {
        accept: "application/vnd.github+json",
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "user-agent": "grass-fetcher",
      },
      body: JSON.stringify({
        query: contributionQuery,
        variables: {
          username: options.username,
          from: `${options.from}T00:00:00.000Z`,
          to: `${options.to}T23:59:59.999Z`,
        },
      }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown network error";
    throw new GithubContributionsError(
      `Failed to reach GitHub: ${message}`,
      502,
      "GITHUB_UNAVAILABLE",
    );
  }

  let payload: GithubGraphqlResponse;
  try {
    payload = (await response.json()) as GithubGraphqlResponse;
  } catch {
    throw new GithubContributionsError(
      "GitHub returned an invalid response",
      502,
      "GITHUB_INVALID_RESPONSE",
    );
  }

  if (!response.ok) {
    const rateLimited =
      response.status === 403 &&
      response.headers.get("x-ratelimit-remaining") === "0";
    const statusCode = rateLimited ? 429 : 502;
    const code = rateLimited
      ? "GITHUB_RATE_LIMITED"
      : response.status === 401
        ? "GITHUB_TOKEN_INVALID"
        : "GITHUB_REQUEST_FAILED";
    throw new GithubContributionsError(
      payload.message ?? `GitHub request failed with status ${response.status}`,
      statusCode,
      code,
    );
  }

  if (payload.errors != null && payload.errors.length > 0) {
    throw new GithubContributionsError(
      payload.errors.map((error) => error.message).join("; "),
      502,
      "GITHUB_GRAPHQL_ERROR",
    );
  }

  const user = payload.data?.user;
  if (user == null) {
    throw new GithubContributionsError(
      `GitHub user '${options.username}' was not found`,
      404,
      "GITHUB_USER_NOT_FOUND",
    );
  }

  const calendar = user.contributionsCollection.contributionCalendar;
  return {
    username: user.login,
    name: user.name,
    avatarUrl: user.avatarUrl,
    profileUrl: user.url,
    from: options.from,
    to: options.to,
    totalContributions: calendar.totalContributions,
    colors: calendar.colors,
    weeks: calendar.weeks,
  };
}
