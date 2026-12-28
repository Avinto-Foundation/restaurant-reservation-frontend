/** A calendar file (iCalendar), which every calendar app can open. */
export function calendarFile(event: {
  id: string
  title: string
  place: string
  text: string
  startsAt: string
  endsAt: string
}): Blob {
  // UTC, so the calendar shows the right moment in every timezone.
  const utc = (moment: string | number) =>
    new Date(moment).toISOString().replace(/[-:]|\.\d{3}/g, '')
  const escape = (text: string) =>
    text.replace(/[\\;,]/g, (sign) => `\\${sign}`).replace(/\r?\n/g, '\\n')
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Sweetable//Booking//EN',
    'BEGIN:VEVENT',
    `UID:${event.id}@sweetable`,
    `DTSTAMP:${utc(Date.now())}`,
    `DTSTART:${utc(event.startsAt)}`,
    `DTEND:${utc(event.endsAt)}`,
    `SUMMARY:${escape(event.title)}`,
    `LOCATION:${escape(event.place)}`,
    `DESCRIPTION:${escape(event.text)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  return new Blob([lines.join('\r\n') + '\r\n'], { type: 'text/calendar' })
}

export function download(file: Blob, name: string) {
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
