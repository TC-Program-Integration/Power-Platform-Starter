/**
 * @file SchedulerPanel.tsx
 * @description Showcase panel: SchedulerCalendar (month, week and day views with drag and drop) drawn with the kit's
 * sample entries. A move or resize is applied to a copy in memory.
 */

import { useMemo, useState } from "react";
import {
  Alert,
  type DayChange,
  type DayString,
  SchedulerCalendar,
  type SchedulerEvent,
  type SchedulerView,
  useLanguage,
} from "@ui";
import { sampleResources, sampleToday } from "@ui/scheduler/sample";
import { sampleEvents } from "@ui/scheduler/sampleEvents";
import "./showcase.css";

const frenchTitles: Record<string, string> = {
  e1: "TC-1042 Montréal",
  e4: "Vacances d’Ana",
  e5: "Jour du Souvenir",
  e7: "TC-1042 contre-vérification",
  e10: "Réunion de planification",
  e12: "Vacances de Ben",
  e13: "TC-7002 Québec",
};
const frenchKinds: Record<string, string> = {
  Booking: "Réservation",
  Vacation: "Vacances",
  Holiday: "Jour férié",
  Meeting: "Réunion",
};
const frenchStatuses: Record<string, string> = {
  Planned: "Planifié",
  Approved: "Approuvé",
  Statutory: "Férié officiel",
};
const frenchFlags: Record<string, string> = { Overlap: "Chevauchement", Weekend: "Fin de semaine" };

/** Translates a sample scheduler event to French while preserving ids and dates. */
function localizeEvent(event: SchedulerEvent): SchedulerEvent {
  return {
    ...event,
    title: frenchTitles[event.id] ?? event.title,
    kind: frenchKinds[event.kind] ?? event.kind,
    status: frenchStatuses[event.status] ?? event.status,
    flags: event.flags.map((flag) => frenchFlags[flag] ?? flag),
  };
}

/** The calendar with the sample entries; dragging a bar to another day moves it and says so. */
export function SchedulerPanel() {
  const { language } = useLanguage();
  const [events, setEvents] = useState(sampleEvents);
  const [view, setView] = useState<SchedulerView>("month");
  const [date, setDate] = useState<DayString>(sampleToday);
  const [moved, setMoved] = useState<{ id: string; start: DayString } | null>(null);
  const shown = useMemo(() => (language === "fr" ? events.map(localizeEvent) : events), [events, language]);
  const move = (change: DayChange) => {
    setEvents((all) =>
      all.map((event) => (event.id === change.id ? { ...event, start: change.start, end: change.end } : event)),
    );
    setMoved({ id: change.id, start: change.start });
  };

  return (
    <div className="qt-stack">
      <SchedulerCalendar
        events={shown}
        resources={sampleResources}
        view={view}
        date={date}
        today={sampleToday}
        onNavigate={setDate}
        onViewChange={setView}
        onMove={move}
        onResize={move}
      />
      {moved ? (
        <Alert>
          {language === "fr" ? `${moved.id} déplacé au ${moved.start}.` : `Moved ${moved.id} to ${moved.start}.`}
        </Alert>
      ) : null}
    </div>
  );
}
