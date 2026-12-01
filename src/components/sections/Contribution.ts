'use client'

import { useCallback, useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { RefreshCw } from 'lucide-react'

type ContributionDay = {
  date: string
  contributionCount: number
  contributionLevel: string
}

type ContributionWeek = {
  contributionDays: ContributionDay[]
}

type ContributionData = {
  totalContributions: number
  weeks: ContributionWeek[]
}

const contributionColors: Record<string, string> = {
  none: '#161b22',
  first_quartile: '#0e4429',
  second_quartile: '#006d32',
  third_quartile: '#26a641',
  fourth_quartile: '#39d353',
}

const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function formatDate(date: string) {
  return new Date(`${date}T00:00:00`).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
}

export default function Contribution() {
  const [contributions, setContributions] = useState<ContributionData | null>(null)
  const [selectedDay, setSelectedDay] = useState<ContributionDay | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)

  const fetchContributions = useCallback(async () => {
    setLoading(true)
    setError(false)

    try {
      const response = await fetch('/api/contribution')

      if (!response.ok) {
        throw new Error('Failed to fetch contributions')
      }

      const data: ContributionData = await response.json()

      setContributions(data)
      setSelectedDay(null)
    } catch {
      setError(true)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void fetchContributions()
  }, [fetchContributions])

  const months = contributions?.weeks.map((week, index) => {
    const firstDayOfMonth = week.contributionDays.find(
      (day) => new Date(`${day.date}T00:00:00`).getDate() <= 7
    )

    return {
      index,
      name: firstDayOfMonth
        ? new Date(`${firstDayOfMonth.date}T00:00:00`)
            .toLocaleDateString('en-US', { month: 'short' })
        : '',
    }
  }) ?? []

  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.6 }}
      className="mt-24 w-full"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h2 className="text-xl md:text-2xl font-semibold text-white">
            Contributions
          </h2>
          <p className="text-sm text-white/45 mt-1">
            A look at my coding activity over the past year.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchContributions}
          disabled={loading}
          aria-label="Refresh contributions"
          className="flex items-center gap-2 text-xs text-white/50 hover:text-white transition-colors disabled:opacity-40"
        >
          <RefreshCw
            size={14}
            className={loading ? 'animate-spin' : ''}
          />
          Refresh
        </button>
      </div>

      <div className="rounded-2xl border border-white/10 bg-[#0d1117] p-4 sm:p-6">
        {loading && !contributions ? (
          <div className="h-40 flex items-center justify-center text-sm text-white/40">
            Loading contributions...
          </div>
        ) : error && !contributions ? (
          <div className="h-40 flex flex-col items-center justify-center gap-3 text-center">
            <p className="text-sm text-white/50">
              Couldn't load contributions.
            </p>
            <button
              type="button"
              onClick={fetchContributions}
              className="text-sm text-white/75 hover:text-white underline underline-offset-4"
            >
              Try again
            </button>
          </div>
        ) : contributions ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
              <p className="text-base sm:text-lg font-medium text-white">
                {contributions.totalContributions.toLocaleString()} contributions in the last year
              </p>
              <span className="text-xs text-white/40">
                @kielsvu
              </span>
            </div>

            <div className="overflow-x-auto pb-3">
              <div className="min-w-max">
                <div
                  className="grid gap-[3px] mb-2 text-[11px] text-white/45"
                  style={{
                    gridTemplateColumns: `repeat(${months.length}, 11px)`,
                  }}
                >
                  {months.map((month) => (
                    <span key={month.index}>
                      {month.name}
                    </span>
                  ))}
                </div>

                <div className="flex gap-[3px]">
                  <div className="grid grid-rows-7 gap-[3px] mr-1">
                    {weekdays.map((day, index) => (
                      <span
                        key={day}
                        className="h-[11px] text-[9px] leading-[11px] text-white/35"
                      >
                        {index % 2 === 1 ? day : ''}
                      </span>
                    ))}
                  </div>

                  {contributions.weeks.map((week, weekIndex) => (
                    <div
                      key={weekIndex}
                      className="grid grid-rows-7 gap-[3px]"
                    >
                      {week.contributionDays.map((day) => (
                        <button
                          key={day.date}
                          type="button"
                          title={`${day.contributionCount} contributions on ${formatDate(day.date)}`}
                          aria-label={`${day.contributionCount} contributions on ${formatDate(day.date)}`}
                          aria-pressed={selectedDay?.date === day.date}
                          onClick={() => setSelectedDay(day)}
                          className={`w-[11px] h-[11px] rounded-[2px] transition-all hover:ring-2 hover:ring-white/60 hover:scale-125 ${
                            selectedDay?.date === day.date
                              ? 'ring-2 ring-white'
                              : ''
                          }`}
                          style={{
                            backgroundColor:
                              contributionColors[day.contributionLevel] ??
                              contributionColors.none,
                          }}
                        />
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 mt-5">
              <p className="text-xs text-white/40">
                {selectedDay
                  ? `${selectedDay.contributionCount} contributions on ${formatDate(selectedDay.date)}`
                  : 'Select a square to see daily activity.'}
              </p>

              <div className="flex items-center gap-2 text-xs text-white/40">
                <span>Less</span>
                {Object.values(contributionColors).map((color, index) => (
                  <span
                    key={index}
                    className="w-[11px] h-[11px] rounded-[2px]"
                    style={{ backgroundColor: color }}
                  />
                ))}
                <span>More</span>
              </div>
            </div>

            {error && (
              <p className="mt-3 text-xs text-white/40">
                Couldn't refresh the latest contributions. Showing the previous data.
              </p>
            )}
          </>
        ) : null}
      </div>
    </motion.div>
  )
            }
