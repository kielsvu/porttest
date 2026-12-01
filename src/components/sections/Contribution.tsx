'use client'

import { memo, useCallback, useEffect, useMemo, useState } from 'react'
import { RefreshCw } from 'lucide-react'

type ContributionLevel =
  | 'none'
  | 'first_quartile'
  | 'second_quartile'
  | 'third_quartile'
  | 'fourth_quartile'

type ContributionDay = {
  date: string
  contributionCount: number
  contributionLevel: ContributionLevel
}

type ContributionWeek = {
  contributionDays: ContributionDay[]
}

type ContributionData = {
  totalContributions: number
  weeks: ContributionWeek[]
}

const contributionColors: Record<ContributionLevel, string> = {
  none: '#161b22',
  first_quartile: '#0e4429',
  second_quartile: '#006d32',
  third_quartile: '#26a641',
  fourth_quartile: '#39d353',
}

const weekdays = ['Mon', 'Wed', 'Fri']

const dateFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
})

const monthFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
})

function formatDate(date: string) {
  return dateFormatter.format(new Date(`${date}T00:00:00`))
}

const ContributionCell = memo(function ContributionCell({
  day,
  onSelect,
}: {
  day: ContributionDay
  onSelect: (day: ContributionDay) => void
}) {
  const formattedDate = formatDate(day.date)

  return (
    <button
      type="button"
      title={`${day.contributionCount} contributions on ${formattedDate}`}
      onClick={() => onSelect(day)}
      aria-label={`${day.contributionCount} contributions on ${formattedDate}`}
      className="aspect-square w-full rounded-[2px] outline-none hover:ring-1 hover:ring-white/60 focus-visible:ring-1 focus-visible:ring-white"
      style={{
        backgroundColor:
          contributionColors[day.contributionLevel] ??
          contributionColors.none,
      }}
    />
  )
})

export default function Contribution() {
  const [data, setData] = useState<ContributionData | null>(null)
  const [selectedDay, setSelectedDay] = useState<ContributionDay | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [lastUpdated, setLastUpdated] = useState('')

  const fetchContributions = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const response = await fetch('/api/contribution', {
        cache: 'no-store',
      })

      if (!response.ok) {
        throw new Error('Failed to load contributions')
      }

      const result: ContributionData = await response.json()

      setData(result)
      setSelectedDay(null)
      setLastUpdated(
        new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        })
      )
    } catch {
      setError('Unable to load GitHub contributions.')
    } finally {
      setLoading(false)
    }
  }, [])

  const handleSelectDay = useCallback((day: ContributionDay) => {
    setSelectedDay(day)
  }, [])

  useEffect(() => {
    fetchContributions()
  }, [fetchContributions])

  const months = useMemo(() => {
    if (!data) return []

    const labels: { name: string; index: number }[] = []
    let previousMonth = -1

    data.weeks.forEach((week, index) => {
      const firstDay = week.contributionDays[0]

      if (!firstDay) return

      const month = new Date(`${firstDay.date}T00:00:00`).getMonth()

      if (month !== previousMonth) {
        labels.push({
          name: monthFormatter.format(
            new Date(`${firstDay.date}T00:00:00`)
          ),
          index,
        })

        previousMonth = month
      }
    })

    return labels
  }, [data])

  return (
    <section className="w-full">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-white">
            Contribution
          </h2>
          <p className="mt-1 text-sm text-white/50">
            {data
              ? `${data.totalContributions.toLocaleString()} contributions in the last year`
              : 'GitHub activity over the last year'}
          </p>
        </div>

        <button
          type="button"
          onClick={fetchContributions}
          disabled={loading}
          aria-label="Refresh contributions"
          className="flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-sm text-white/60 transition hover:border-white/20 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          <RefreshCw
            size={14}
            className={loading ? 'animate-spin' : ''}
          />
          Refresh
        </button>
      </div>

      <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4 sm:p-5">
        {loading && !data ? (
          <div className="flex min-h-[150px] items-center justify-center text-sm text-white/50">
            Loading contributions...
          </div>
        ) : error && !data ? (
          <div className="flex min-h-[150px] flex-col items-center justify-center gap-3 text-center">
            <p className="text-sm text-white/50">{error}</p>
            <button
              type="button"
              onClick={fetchContributions}
              className="text-sm text-white transition hover:text-white/70"
            >
              Try again
            </button>
          </div>
        ) : data ? (
          <>
            <div className="overflow-x-auto pb-2">
              <div className="min-w-[680px]">
                <div className="mb-2 grid grid-cols-[32px_1fr] gap-2">
                  <div />
                  <div className="relative h-4">
                    {months.map((month) => (
                      <span
                        key={`${month.name}-${month.index}`}
                        className="absolute text-[10px] text-white/40"
                        style={{
                          left: `${(month.index / data.weeks.length) * 100}%`,
                        }}
                      >
                        {month.name}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-[32px_1fr] gap-2">
                  <div className="flex flex-col justify-between py-1">
                    {weekdays.map((day) => (
                      <span
                        key={day}
                        className="text-[10px] text-white/40"
                      >
                        {day}
                      </span>
                    ))}
                  </div>

                  <div className="flex gap-[3px]">
                    {data.weeks.map((week, weekIndex) => (
                      <div
                        key={weekIndex}
                        className="flex flex-1 flex-col gap-[3px]"
                      >
                        {week.contributionDays.map((day) => (
                          <ContributionCell
                            key={day.date}
                            day={day}
                            onSelect={handleSelectDay}
                          />
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="min-h-5 text-xs text-white/50">
                {selectedDay
                  ? `${selectedDay.contributionCount} contributions on ${formatDate(selectedDay.date)}`
                  : 'Select a day to view its activity'}
              </p>

              <div className="flex items-center gap-1.5">
                <span className="mr-1 text-[10px] text-white/40">
                  Less
                </span>

                {Object.values(contributionColors).map((color, index) => (
                  <span
                    key={index}
                    className="h-3 w-3 rounded-[2px]"
                    style={{ backgroundColor: color }}
                  />
                ))}

                <span className="ml-1 text-[10px] text-white/40">
                  More
                </span>
              </div>
            </div>

            {lastUpdated && (
              <p className="mt-3 text-right text-[10px] text-white/30">
                Updated at {lastUpdated}
              </p>
            )}
          </>
        ) : null}
      </div>
    </section>
  )
}
