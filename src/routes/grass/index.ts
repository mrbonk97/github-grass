import { type FastifyPluginAsync } from 'fastify'
import {
  fetchGithubContributions,
  GithubContributionsError,
  type GrassCalendar
} from '../../services/github-contributions'

interface GrassParams {
  username: string
}

interface GrassQuerystring {
  from?: string
  to?: string
}

export interface GrassRouteOptions {
  githubClient?: (input: {
    username: string
    from: string
    to: string
  }) => Promise<GrassCalendar>
}

const datePattern = /^\d{4}-\d{2}-\d{2}$/
const usernamePattern = /^(?!-)[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/

function isValidDate (value: string): boolean {
  if (!datePattern.test(value)) return false
  const date = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

function defaultDateRange (): { from: string; to: string } {
  const today = new Date()
  const to = today.toISOString().slice(0, 10)
  today.setUTCDate(today.getUTCDate() - 365)
  return { from: today.toISOString().slice(0, 10), to }
}

const grass: FastifyPluginAsync<GrassRouteOptions> = async (fastify, opts): Promise<void> => {
  fastify.get<{ Params: GrassParams; Querystring: GrassQuerystring }>('/:username', {
    schema: {
      params: {
        type: 'object',
        required: ['username'],
        properties: { username: { type: 'string', minLength: 1, maxLength: 39 } }
      },
      querystring: {
        type: 'object',
        properties: {
          from: { type: 'string' },
          to: { type: 'string' }
        }
      }
    }
  }, async (request, reply) => {
    const defaults = defaultDateRange()
    const from = request.query.from ?? defaults.from
    const to = request.query.to ?? defaults.to

    if (!usernamePattern.test(request.params.username)) {
      return await reply.code(400).send({
        code: 'INVALID_USERNAME',
        message: 'username must be a valid GitHub username'
      })
    }

    if (!isValidDate(from) || !isValidDate(to)) {
      return await reply.code(400).send({
        code: 'INVALID_DATE',
        message: 'from and to must be valid dates in YYYY-MM-DD format'
      })
    }

    const fromTime = Date.parse(`${from}T00:00:00.000Z`)
    const toTime = Date.parse(`${to}T00:00:00.000Z`)
    const rangeInDays = (toTime - fromTime) / 86_400_000
    if (rangeInDays < 0 || rangeInDays > 365) {
      return await reply.code(400).send({
        code: 'INVALID_DATE_RANGE',
        message: 'from must be before to and the range cannot exceed 366 calendar days'
      })
    }

    try {
      const client = opts.githubClient ?? fetchGithubContributions
      return await client({ username: request.params.username, from, to })
    } catch (error) {
      if (error instanceof GithubContributionsError) {
        return await reply.code(error.statusCode).send({
          code: error.code,
          message: error.message
        })
      }
      throw error
    }
  })
}

export default grass
