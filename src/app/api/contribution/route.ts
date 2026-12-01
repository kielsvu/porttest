type ContributionDay = {
  date: string
  contributionCount: number
  contributionLevel: string
}

type GitHubResponse = {
  data?: {
    user?: {
      contributionsCollection: {
        contributionCalendar: {
          totalContributions: number
          weeks: {
            contributionDays: ContributionDay[]
          }[]
        }
      }
    } | null
  } | null
  errors?: { message: string }[]
}

const GITHUB_USERNAME = 'kielsvu'

export const revalidate = 3600

export async function GET() {
  const token = process.env.GITHUB_TOKEN

  if (!token) {
    return Response.json(
      { error: 'GitHub token is not configured.' },
      { status: 503 }
    )
  }

  const endDate = new Date()
  const startDate = new Date(endDate)

  startDate.setUTCDate(startDate.getUTCDate() - 364)
  startDate.setUTCHours(0, 0, 0, 0)

  const query = `
    query($username: String!, $from: DateTime!, $to: DateTime!) {
      user(login: $username) {
        contributionsCollection(from: $from, to: $to) {
          contributionCalendar {
            totalContributions
            weeks {
              contributionDays {
                date
                contributionCount
                contributionLevel
              }
            }
          }
        }
      }
    }
  `

  try {
    const response = await fetch('https://api.github.com/graphql', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        query,
        variables: {
          username: GITHUB_USERNAME,
          from: startDate.toISOString(),
          to: endDate.toISOString(),
        },
      }),
      next: { revalidate: 3600 },
    })

    if (!response.ok) {
      return Response.json(
        { error: 'Unable to fetch GitHub contributions.' },
        { status: response.status }
      )
    }

    const result: GitHubResponse = await response.json()
    const calendar =
      result.data?.user?.contributionsCollection.contributionCalendar

    if (result.errors?.length || !calendar) {
      return Response.json(
        { error: 'Unable to retrieve contribution data.' },
        { status: 502 }
      )
    }

    return Response.json({
      totalContributions: calendar.totalContributions,
      weeks: calendar.weeks.map((week) => ({
        contributionDays: week.contributionDays.map((day) => ({
          date: day.date,
          contributionCount: day.contributionCount,
          contributionLevel: day.contributionLevel.toLowerCase(),
        })),
      })),
    })
  } catch {
    return Response.json(
      { error: 'GitHub connection failed.' },
      { status: 500 }
    )
  }
}
