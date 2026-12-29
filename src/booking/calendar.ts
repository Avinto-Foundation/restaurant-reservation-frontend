interface CalendarEvent {
  title: string
  place: string
  text: string
  /** On the restaurant's clock, such as 2027-01-01T19:30:00+05:45. */
  startsAt: string
  endsAt: string
}

/**
 * Google's page for a new event, filled in. The address goes to Google, so
 * never put the guest's details or the secure link of a booking in it.
 */
export function googleCalendarUrl(event: CalendarEvent, timezone: string): string {
  // The restaurant's own clock, 20270101T193000. The timezone goes next to it.
  const local = (moment: string) => moment.slice(0, 19).replace(/[-:]/g, '')
  const query = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.title,
    dates: `${local(event.startsAt)}/${local(event.endsAt)}`,
    ctz: timezone,
    location: event.place,
    details: event.text,
  })
  return `https://calendar.google.com/calendar/render?${query}`
}

/** A calendar file (iCalendar), which every calendar app can open. */
export function calendarFile(event: CalendarEvent & { id: string }): Blob {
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
