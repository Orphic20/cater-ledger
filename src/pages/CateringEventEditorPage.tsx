import { FormEvent, useState } from "react";
import { Link, useLocation } from "wouter";
import { ArrowLeft, CircleAlert, Printer, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { AppShell } from "@/components/AppShell";
import { LedgerState } from "@/components/LedgerState";
import { manilaToday } from "@/lib/soa";
import {
  errorMessage,
  useCateringEvents,
  useClients,
  useDeleteCateringEvent,
  useSaveCateringEvent,
  type CateringDayMenu,
} from "@/lib/tracker";

const MEALS = [
  ["breakfast", "Breakfast"],
  ["amSnacks", "AM Snacks"],
  ["lunch", "Lunch"],
  ["pmSnacks", "PM Snacks"],
  ["dinner", "Dinner"],
] as const;

type MealKey = (typeof MEALS)[number][0];
type MealFlags = Record<MealKey, boolean>;

function emptyMeals(): MealFlags {
  return { breakfast: false, amSnacks: false, lunch: false, pmSnacks: false, dinner: false };
}

function mealsFromDay(day: CateringDayMenu): MealFlags {
  return {
    breakfast: Boolean(day.breakfast.trim()),
    amSnacks: Boolean(day.amSnacks.trim()),
    lunch: Boolean(day.lunch.trim()),
    pmSnacks: Boolean(day.pmSnacks.trim()),
    dinner: Boolean(day.dinner.trim()),
  };
}

function addDays(iso: string, days: number) {
  const date = new Date(`${iso}T12:00:00`);
  date.setDate(date.getDate() + days);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function dateLabel(iso: string) {
  return new Date(`${iso}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export default function CateringEventEditorPage({ eventId }: { eventId: string | null }) {
  const clientsQuery = useClients();
  const eventsQuery = useCateringEvents();
  if (!clientsQuery.data || !eventsQuery.data) {
    return (
      <AppShell>
        <div className="page-wrap">
          <LedgerState isLoading={clientsQuery.isLoading || eventsQuery.isLoading} error={clientsQuery.error ?? eventsQuery.error} />
        </div>
      </AppShell>
    );
  }

  const existing = eventId ? eventsQuery.data.find(item => item.id === eventId) : undefined;
  if (eventId && !existing) {
    return (
      <AppShell>
        <div className="page-wrap">
          <div className="empty-state">
            <h2>Event not found</h2>
            <p>That catering event isn’t in your ledger.</p>
            <Link href="/calendar" className="text-link">Back to Calendar</Link>
          </div>
        </div>
      </AppShell>
    );
  }

  const params = new URLSearchParams(window.location.search);
  const focusDate = params.get("date") || "";
  const sortedDays = [...(existing?.days ?? [])].sort((a, b) => a.eventDate.localeCompare(b.eventDate));
  const start = sortedDays[0]?.eventDate || focusDate || manilaToday();

  return (
    <EventForm
      key={existing?.id ?? "new"}
      existingId={existing?.id}
      initialName={existing?.name ?? ""}
      initialClientId={existing?.clientId ?? "unassigned"}
      initialNotes={existing?.notes ?? ""}
      initialPax={existing?.pax == null ? "" : String(existing.pax)}
      initialStart={start}
      initialDays={sortedDays.length || 1}
      initialMeals={sortedDays.map(day => mealsFromDay(day))}
      clients={clientsQuery.data}
    />
  );
}

function EventForm({
  existingId,
  initialName,
  initialClientId,
  initialNotes,
  initialPax,
  initialStart,
  initialDays,
  initialMeals,
  clients,
}: {
  existingId?: string;
  initialName: string;
  initialClientId: string;
  initialNotes: string;
  initialPax: string;
  initialStart: string;
  initialDays: number;
  initialMeals: MealFlags[];
  clients: { id: string; name: string | null }[];
}) {
  const saveEvent = useSaveCateringEvent();
  const deleteEvent = useDeleteCateringEvent();
  const [, setLocation] = useLocation();
  const [name, setName] = useState(initialName);
  const [clientId, setClientId] = useState(initialClientId);
  const [startDate, setStartDate] = useState(initialStart);
  const [dayCount, setDayCount] = useState(String(initialDays));
  const [pax, setPax] = useState(initialPax);
  const [meals, setMeals] = useState<MealFlags[]>(() => {
    const count = Math.max(1, initialDays);
    return Array.from({ length: count }, (_, index) => initialMeals[index] ?? emptyMeals());
  });
  const [showDelete, setShowDelete] = useState(false);

  const agencyName = clientId === "unassigned"
    ? "Unassigned"
    : (clients.find(client => client.id === clientId)?.name?.trim() || "Unnamed agency");
  const count = Math.max(0, Math.floor(Number(dayCount)));
  const paxValue = pax.trim() === "" ? null : Number(pax);
  const paxInvalid = paxValue == null || !Number.isInteger(paxValue) || paxValue < 1;
  const canSave = Boolean(startDate) && count >= 1 && !paxInvalid;

  const resizeDays = (nextCount: number) => {
    setMeals(current => Array.from({ length: nextCount }, (_, index) => current[index] ?? emptyMeals()));
  };

  const toggleMeal = (index: number, key: MealKey) => {
    setMeals(current => current.map((day, dayIndex) => dayIndex === index ? { ...day, [key]: !day[key] } : day));
  };

  const onSave = async (event: FormEvent) => {
    event.preventDefault();
    if (!canSave || paxValue == null) {
      toast.error("Add the start date, number of days, and number of pax.");
      return;
    }
    try {
      await saveEvent.mutateAsync({
        id: existingId,
        clientId: clientId === "unassigned" ? null : clientId,
        name,
        notes: initialNotes,
        pax: paxValue,
        days: Array.from({ length: count }, (_, index) => {
          const flags = meals[index] ?? emptyMeals();
          return {
            eventDate: addDays(startDate, index),
            breakfast: flags.breakfast ? "Yes" : "",
            amSnacks: flags.amSnacks ? "Yes" : "",
            lunch: flags.lunch ? "Yes" : "",
            pmSnacks: flags.pmSnacks ? "Yes" : "",
            dinner: flags.dinner ? "Yes" : "",
          };
        }),
      });
      toast.success(existingId ? "Catering event updated" : "Catering event saved");
      setLocation(`/calendar?date=${encodeURIComponent(startDate)}`);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const confirmDelete = async () => {
    if (!existingId) return;
    try {
      await deleteEvent.mutateAsync(existingId);
      toast.success("Catering event deleted");
      setLocation("/calendar");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const endDate = startDate && count >= 1 ? addDays(startDate, count - 1) : "";

  return (
    <AppShell>
      <div className="page-wrap editor-page catering-event-editor">
        <section className="event-print-sheet">
          <div className="print-brand">
            <img src="/lai-logo.webp" alt="" />
            <div>
              <strong>LAi Catering Services</strong>
              <span>CATERING EVENT</span>
            </div>
          </div>
          <h1>{name.trim() || "Untitled event"}</h1>
          <div className="event-print-facts">
            <div><span>AGENCY</span><strong>{agencyName}</strong></div>
            <div><span>PAX</span><strong>{pax || "—"}</strong></div>
            <div><span>START</span><strong>{startDate ? dateLabel(startDate) : "—"}</strong></div>
            <div><span>DAYS</span><strong>{count >= 1 ? String(count) : "—"}</strong></div>
            {endDate && endDate !== startDate && <div><span>END</span><strong>{dateLabel(endDate)}</strong></div>}
          </div>
          {startDate && count >= 1 && Array.from({ length: count }, (_, index) => {
            const date = addDays(startDate, index);
            const flags = meals[index] ?? emptyMeals();
            const chosen = MEALS.filter(([key]) => flags[key]).map(([, label]) => label);
            return (
              <article key={date} className="event-print-day">
                <strong>Day {index + 1}</strong>
                <p className="meal-day-date">{dateLabel(date)}</p>
                <p>{chosen.length ? chosen.join(" · ") : "No meals checked"}</p>
              </article>
            );
          })}
        </section>
        <Link href={startDate ? `/calendar?date=${encodeURIComponent(startDate)}` : "/calendar"} className="back-link"><ArrowLeft size={16} />Back to Calendar</Link>
        <div className="page-heading editor-heading">
          <div>
            <div className="eyebrow">{existingId ? "CATERING EVENT" : "NEW CATERING EVENT"}</div>
            <h1>{existingId ? (name.trim() || "Untitled event") : "Add a Catering Event"}</h1>
            <p>Name, agency, date, pax, and which meals each day includes.</p>
          </div>
          <div className="heading-actions no-print">
            <Button type="button" variant="outline" onClick={() => window.print()}>
              <Printer size={15} />Print
            </Button>
            {existingId && (
              <Button
                className="add-button"
                onClick={() => {
                  const query = new URLSearchParams({ eventId: existingId });
                  if (clientId !== "unassigned") query.set("clientId", clientId);
                  setLocation(`/soa/new?${query.toString()}`);
                }}
              >
                Create SOA
              </Button>
            )}
          </div>
        </div>

        <form className="editor-card" onSubmit={onSave}>
          <section className="form-section">
            <div className="form-section-title">
              <span className="form-step">1</span>
              <div><h2>Event details</h2><p>Who the booking is for, when it starts, and how many people.</p></div>
            </div>
            <div className="form-grid">
              <label className="form-field">
                <span>Event name</span>
                <input value={name} onChange={event => setName(event.target.value)} placeholder="e.g. December training" />
              </label>
              <label className="form-field">
                <span>Agency</span>
                <div className="select-wrap">
                  <select value={clientId} onChange={event => setClientId(event.target.value)}>
                    <option value="unassigned">Unassigned</option>
                    {clients.map(client => (
                      <option key={client.id} value={client.id}>{client.name?.trim() || "Unnamed agency"}</option>
                    ))}
                  </select>
                </div>
              </label>
              <label className="form-field">
                <span>Date</span>
                <input type="date" value={startDate} onChange={event => setStartDate(event.target.value)} />
              </label>
              <label className="form-field">
                <span>Number of pax</span>
                <input inputMode="numeric" value={pax} onChange={event => setPax(event.target.value.replace(/[^\d]/g, ""))} placeholder="e.g. 50" />
              </label>
              <label className="form-field">
                <span>Number of days</span>
                <input
                  inputMode="numeric"
                  value={dayCount}
                  onChange={event => {
                    const next = event.target.value.replace(/[^\d]/g, "");
                    setDayCount(next);
                    const parsed = Math.floor(Number(next));
                    if (parsed >= 1) resizeDays(parsed);
                  }}
                  placeholder="1"
                />
              </label>
            </div>
          </section>

          <section className="form-section catering-section">
            <div className="form-section-title">
              <span className="form-step event-step">2</span>
              <div>
                <h2>Meals</h2>
                <p>Check the meals included on each day.</p>
              </div>
            </div>
            {startDate && count >= 1 ? (
              <div className="menu-day-list">
                {Array.from({ length: count }, (_, index) => {
                  const date = addDays(startDate, index);
                  const flags = meals[index] ?? emptyMeals();
                  return (
                    <article key={date} className="menu-day-card">
                      <div className="menu-day-heading">
                        <div>
                          <strong>Day {index + 1}</strong>
                          <p className="meal-day-date">{dateLabel(date)}</p>
                        </div>
                      </div>
                      <div className="meal-checks">
                        {MEALS.map(([key, label]) => (
                          <label key={key} className="meal-check">
                            <input type="checkbox" checked={flags[key]} onChange={() => toggleMeal(index, key)} />
                            <span>{label}</span>
                          </label>
                        ))}
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <p className="meal-day-date">Pick a start date and at least one day.</p>
            )}
          </section>

          {showDelete && existingId && (
            <div className="confirm-payment confirm-delete">
              <CircleAlert size={20} />
              <div className="confirm-copy">
                <strong>Delete this catering event?</strong>
                <p>Linked SOAs stay in the ledger but become unlinked from this event.</p>
              </div>
              <Button type="button" variant="outline" onClick={() => setShowDelete(false)}>Cancel</Button>
              <Button type="button" className="delete-action" disabled={deleteEvent.isPending} onClick={() => { void confirmDelete(); }}>Delete event</Button>
            </div>
          )}

          <div className="form-footer">
            <div className="form-footer-note">{count >= 1 ? `${count} ${count === 1 ? "day" : "days"} · ${pax || "—"} pax` : "Add the date, days, and pax."}</div>
            <div className="footer-actions">
              {existingId && (
                <Button type="button" variant="outline" className="delete-outline" onClick={() => setShowDelete(true)}>
                  <Trash2 size={15} />Delete
                </Button>
              )}
              <Button type="button" variant="outline" onClick={() => setLocation(startDate ? `/calendar?date=${encodeURIComponent(startDate)}` : "/calendar")}>Cancel</Button>
              <Button type="submit" className="save-button" disabled={!canSave || saveEvent.isPending}>
                <Save size={16} />Save event
              </Button>
            </div>
          </div>
        </form>
      </div>
    </AppShell>
  );
}
