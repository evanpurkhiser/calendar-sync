type CalendarEvent = GoogleAppsScript.Calendar.CalendarEvent;
type Calendar = GoogleAppsScript.Calendar.Calendar;

type StaleReason = 'source deleted' | 'source moved';
interface ClassifiedEvent {
  event: CalendarEvent;
  sourceId: string;
  reason: StaleReason | null;
}

const configuration = {
  searchDays: 14,
  calendarTo: 'evan.purkhiser@sentry.io',
  calendarFrom: 'evanpurkhiser@gmail.com',
  patterns: ['.*'],
  syncedColor: CalendarApp.EventColor.GRAY,
};

function sameTimes(source: CalendarEvent, synced: CalendarEvent) {
  if (source.isAllDayEvent() !== synced.isAllDayEvent()) {
    return false;
  }
  if (source.isAllDayEvent()) {
    return (
      source.getAllDayStartDate().getTime() === synced.getAllDayStartDate().getTime() &&
      source.getAllDayEndDate().getTime() === synced.getAllDayEndDate().getTime()
    );
  }
  return (
    source.getStartTime().getTime() === synced.getStartTime().getTime() &&
    source.getEndTime().getTime() === synced.getEndTime().getTime()
  );
}

function parseSourceId(event: CalendarEvent, prefix: string): string | null {
  const description = event.getDescription();
  return description && description.startsWith(prefix)
    ? description.slice(prefix.length)
    : null;
}

function createSyncedEvent(
  calendar: Calendar,
  source: CalendarEvent,
  description: string,
): CalendarEvent {
  const title = `Synced: ${source.getTitle()}`;
  const opts = {description};
  const created = source.isAllDayEvent()
    ? calendar.createAllDayEvent(
        title,
        source.getAllDayStartDate(),
        source.getAllDayEndDate(),
        opts,
      )
    : calendar.createEvent(title, source.getStartTime(), source.getEndTime(), opts);
  created.setVisibility(CalendarApp.Visibility.PRIVATE);
  created.setColor(configuration.syncedColor as unknown as string);
  created.removeAllReminders();
  return created;
}

function getSoleCalendar(name: string): Calendar | null {
  const matches = CalendarApp.getCalendarsByName(name);
  if (matches.length !== 1) {
    Logger.log(`Found ${matches.length} calendars for ${name}, cannot continue.`);
    return null;
  }
  return matches[0];
}

// oxlint-disable-next-line no-unused-vars -- Google Apps Script entry point
function syncEvents() {
  const toCalendar = getSoleCalendar(configuration.calendarTo);
  const fromCalendar = getSoleCalendar(configuration.calendarFrom);
  if (!toCalendar || !fromCalendar) {
    return;
  }

  const now = new Date();
  const later = new Date(now.getTime() + 1000 * 60 * 60 * 24 * configuration.searchDays);

  const fromEvents = fromCalendar.getEvents(now, later);
  const toEvents = toCalendar.getEvents(now, later);
  Logger.log(`Found ${fromEvents.length} events on calendar ${fromCalendar.getName()}`);
  Logger.log(`Found ${toEvents.length} events on calendar ${toCalendar.getName()}`);

  const syncPrefix = `Synced event from ${configuration.calendarFrom}: `;
  const fromEventsById = new Map(fromEvents.map(e => [e.getId(), e]));

  const classify = (event: CalendarEvent, sourceId: string): ClassifiedEvent => {
    const source = fromEventsById.get(sourceId);
    if (!source) {
      return {event, sourceId, reason: 'source deleted'};
    }
    if (!sameTimes(source, event)) {
      return {event, sourceId, reason: 'source moved'};
    }
    return {event, sourceId, reason: null};
  };

  const classified: ClassifiedEvent[] = toEvents
    .map(event => ({event, sourceId: parseSourceId(event, syncPrefix)}))
    .filter((x): x is {event: CalendarEvent; sourceId: string} => x.sourceId !== null)
    .map(({event, sourceId}) => classify(event, sourceId));

  classified
    .filter(({reason}) => reason !== null)
    .forEach(({event, reason}) => {
      Logger.log(`Deleting synced event (${reason}): ${event.getTitle()}`);
      event.deleteEvent();
    });

  const validSourceIds = new Set(
    classified.filter(({reason}) => reason === null).map(({sourceId}) => sourceId),
  );

  const regexen = configuration.patterns.map(p => new RegExp(p, 'i'));
  const matchesPattern = (e: CalendarEvent) => regexen.some(r => r.test(e.getTitle()));

  fromEvents
    .filter(matchesPattern)
    .filter(e => !validSourceIds.has(e.getId()))
    .forEach(fromEvent => {
      Logger.log(`Syncing event: ${fromEvent.getTitle()}`);
      const created = createSyncedEvent(
        toCalendar,
        fromEvent,
        `${syncPrefix}${fromEvent.getId()}`,
      );
      Logger.log(
        `Created new event - title: ${created.getTitle()}, id: ${created.getId()}`,
      );
    });
}
