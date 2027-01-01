import { useEffect, useMemo, useState } from 'react'
import { announcements } from '../data/announcements'
import { holidayWindow, newYearNotice } from '../services/newYear'

export default function useAnnouncements() {
  const [year, setYear] = useState(() => holidayWindow().year)
  useEffect(() => {
    let timer
    function sync() {
      clearTimeout(timer)
      const now = Date.now()
      const season = holidayWindow(now)
      setYear(season.year)
      timer = setTimeout(sync, Math.min(86400000, season.next - now))
    }
    sync()
    window.addEventListener('pageshow', sync)
    window.addEventListener('focus', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('pageshow', sync)
      window.removeEventListener('focus', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [])
  return useMemo(() => year ? [newYearNotice(year), ...announcements] : announcements, [year])
}