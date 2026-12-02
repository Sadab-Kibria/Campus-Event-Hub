"use client";

import React, { useCallback, useEffect, useState } from "react";
import type {
  AnalyticsSummary,
  Booking,
  CampusEvent,
  NotificationChannel,
  NotificationRecord,
  PricingTier,
  User,
  UserRole,
} from "@/domain/types";

interface StatusBanner {
  type: "success" | "error";
  message: string;
}

export default function EventHubClient() {
  const [users, setUsers] = useState<User[]>([]);
  const [activeUserId, setActiveUserId] = useState<string>("");
  const [events, setEvents] = useState<CampusEvent[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [statusBanner, setStatusBanner] = useState<StatusBanner | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);

  // Booking selection state
  const [pricingTier, setPricingTier] = useState<PricingTier>("STUDENT");
  const [notificationChannel, setNotificationChannel] =
    useState<NotificationChannel>("EMAIL");

  // Registration form state
  const [regName, setRegName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regRole, setRegRole] = useState<UserRole>("STUDENT");

  // Event creation form state
  const [evtTitle, setEvtTitle] = useState("");
  const [evtDesc, setEvtDesc] = useState("");
  const [evtVenue, setEvtVenue] = useState("");
  const [evtDate, setEvtDate] = useState("2026-12-28T10:00");
  const [evtPrice, setEvtPrice] = useState("400");
  const [evtSeats, setEvtSeats] = useState("50");

  const loadDashboard = useCallback(async (selectedUserId?: string) => {
    try {
      const [authRes, eventsRes, analyticsRes] = await Promise.all([
        fetch("/api/auth", { cache: "no-store" }),
        fetch("/api/events", { cache: "no-store" }),
        fetch("/api/analytics", { cache: "no-store" }),
      ]);

      const authData = await authRes.json();
      const eventsData = await eventsRes.json();
      const analyticsData = await analyticsRes.json();

      const fetchedUsers: User[] = authData.users ?? [];
      setUsers(fetchedUsers);
      setEvents(eventsData.events ?? []);
      setSummary(analyticsData.summary ?? null);

      const effectiveUserId =
        selectedUserId || fetchedUsers[0]?.id || "";
      if (effectiveUserId) {
        setActiveUserId((prev) => prev || effectiveUserId);
        const bookingsRes = await fetch(
          `/api/bookings?userId=${encodeURIComponent(effectiveUserId)}`,
          { cache: "no-store" }
        );
        const bookingsData = await bookingsRes.json();
        setBookings(bookingsData.bookings ?? []);
        setNotifications(bookingsData.notifications ?? []);
      }
    } catch {
      setStatusBanner({
        type: "error",
        message: "Failed to load dashboard data from server.",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const handleUserChange = async (nextUserId: string) => {
    setActiveUserId(nextUserId);
    setStatusBanner(null);
    await loadDashboard(nextUserId);
  };

  const handleRegisterUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setStatusBanner(null);
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: regName,
          email: regEmail,
          role: regRole,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusBanner({ type: "error", message: data.error ?? "Registration failed." });
        return;
      }
      setRegName("");
      setRegEmail("");
      setActiveUserId(data.user.id);
      setStatusBanner({
        type: "success",
        message: `Registered ${data.user.name} (${data.user.role}).`,
      });
      await loadDashboard(data.user.id);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setStatusBanner(null);
    try {
      const res = await fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: evtTitle,
          description: evtDesc,
          venue: evtVenue,
          eventDate: new Date(evtDate).toISOString(),
          basePriceBdt: Number(evtPrice),
          totalSeats: Number(evtSeats),
          organizerId: activeUserId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusBanner({ type: "error", message: data.error ?? "Could not create event." });
        return;
      }
      setEvtTitle("");
      setEvtDesc("");
      setEvtVenue("");
      setStatusBanner({
        type: "success",
        message: `Created event "${data.event.title}" with ${data.event.totalSeats} seats.`,
      });
      await loadDashboard(activeUserId);
    } finally {
      setSubmitting(false);
    }
  };

  const handleBookTicket = async (eventId: string) => {
    if (!activeUserId) {
      setStatusBanner({ type: "error", message: "Select or register a user first." });
      return;
    }
    setSubmitting(true);
    setStatusBanner(null);
    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId,
          userId: activeUserId,
          pricingTier,
          notificationChannel,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusBanner({ type: "error", message: data.error ?? "Booking failed." });
        return;
      }
      setStatusBanner({
        type: "success",
        message: `Ticket ${data.booking.id} confirmed! Paid BDT ${data.booking.finalPriceBdt} (${data.booking.pricingTier}). Alert sent via ${data.notification.channel}.`,
      });
      await loadDashboard(activeUserId);
    } finally {
      setSubmitting(false);
    }
  };

  const activeUser = users.find((u) => u.id === activeUserId) ?? null;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <header className="mb-8 flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">
            Campus Event &amp; Ticketing Hub
          </h1>
        </div>

        <div className="flex flex-col gap-1.5 sm:min-w-72">
          <label
            htmlFor="active-user-select"
            className="text-xs font-semibold uppercase tracking-wide text-slate-700"
          >
            Active Campus Account
          </label>
          <select
            id="active-user-select"
            name="activeUserId"
            value={activeUserId}
            onChange={(e) => void handleUserChange(e.target.value)}
            className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs"
          >
            {users.map((user) => (
              <option key={user.id} value={user.id}>
                {user.name} ({user.role})
              </option>
            ))}
          </select>
          {activeUser && (
            <p className="text-xs text-slate-500">
              Signed in as <span className="font-medium">{activeUser.email}</span>
            </p>
          )}
        </div>
      </header>

      {statusBanner && (
        <div
          id="status-banner"
          role="status"
          aria-live="polite"
          className={`mb-6 rounded-lg border px-4 py-3 text-sm font-medium ${statusBanner.type === "success"
            ? "border-teal-300 bg-teal-50 text-teal-900"
            : "border-rose-300 bg-rose-50 text-rose-900"
            }`}
        >
          {statusBanner.message}
        </div>
      )}

      {/* Module 5: Analytics & Reporting */}
      <section aria-labelledby="analytics-heading" className="mb-8">
        <h2 id="analytics-heading" className="mb-3 text-lg font-semibold text-slate-900">
          Live Campus Analytics
        </h2>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <p className="text-xs font-medium text-slate-500">Total Events</p>
            <p
              id="metric-total-events"
              className="mt-1 text-2xl font-bold text-slate-900"
            >
              {summary?.totalEvents ?? 0}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <p className="text-xs font-medium text-slate-500">Confirmed Bookings</p>
            <p
              id="metric-confirmed-bookings"
              className="mt-1 text-2xl font-bold text-slate-900"
            >
              {summary?.confirmedBookings ?? 0}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <p className="text-xs font-medium text-slate-500">Total Revenue (BDT)</p>
            <p
              id="metric-total-revenue"
              className="mt-1 text-2xl font-bold text-teal-700"
            >
              BDT {summary?.totalRevenueBdt ?? 0}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <p className="text-xs font-medium text-slate-500">Seat Occupancy</p>
            <p
              id="metric-occupancy-rate"
              className="mt-1 text-2xl font-bold text-slate-900"
            >
              {summary?.occupancyRatePercent ?? 0}%
            </p>
          </div>
        </div>
      </section>

      <div className="grid gap-8 lg:grid-cols-3">
        {/* Left 2 Columns: Events & Booking */}
        <section aria-labelledby="events-heading" className="lg:col-span-2">
          <div className="mb-4 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 id="events-heading" className="text-lg font-semibold text-slate-900">
                Upcoming Campus Events
              </h2>
              <p className="text-xs text-slate-500">
                Select pricing strategy &amp; notification channel before booking.
              </p>
            </div>

            <div className="flex flex-wrap gap-4">
              <fieldset className="flex flex-wrap items-center gap-3">
                <legend className="mb-1 text-xs font-semibold text-slate-700">
                  Pricing Tier (Strategy)
                </legend>
                {(
                  [
                    { value: "REGULAR", label: "Regular (100%)" },
                    { value: "STUDENT", label: "Student (-50%)" },
                    { value: "EARLY_BIRD", label: "Early Bird (-25%)" },
                  ] as const
                ).map((option) => (
                  <label
                    key={option.value}
                    htmlFor={`tier-${option.value}`}
                    className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-700"
                  >
                    <input
                      id={`tier-${option.value}`}
                      type="radio"
                      name="pricingTier"
                      value={option.value}
                      checked={pricingTier === option.value}
                      onChange={() => setPricingTier(option.value)}
                      className="accent-teal-700"
                    />
                    {option.label}
                  </label>
                ))}
              </fieldset>

              <fieldset className="flex items-center gap-3">
                <legend className="mb-1 text-xs font-semibold text-slate-700">
                  Alert Channel (Factory)
                </legend>
                {(["EMAIL", "IN_APP"] as const).map((channel) => (
                  <label
                    key={channel}
                    htmlFor={`channel-${channel}`}
                    className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-700"
                  >
                    <input
                      id={`channel-${channel}`}
                      type="radio"
                      name="notificationChannel"
                      value={channel}
                      checked={notificationChannel === channel}
                      onChange={() => setNotificationChannel(channel)}
                      className="accent-teal-700"
                    />
                    {channel}
                  </label>
                ))}
              </fieldset>
            </div>
          </div>

          {loading ? (
            <p className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
              Loading events...
            </p>
          ) : (
            <div className="space-y-4">
              {events.map((event) => {
                const multiplier =
                  pricingTier === "STUDENT" ? 0.5 : pricingTier === "EARLY_BIRD" ? 0.75 : 1;
                const previewPrice = Math.round(event.basePriceBdt * multiplier);
                const soldOut = event.availableSeats <= 0;

                return (
                  <article
                    key={event.id}
                    data-event-id={event.id}
                    className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
                  >
                    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                      <div className="space-y-1.5">
                        <h3 className="text-base font-bold text-slate-900">
                          {event.title}
                        </h3>
                        <p className="text-sm text-slate-600">{event.description}</p>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-xs text-slate-500">
                          <span>Venue: {event.venue}</span>
                          <span>
                            Date: {new Date(event.eventDate).toLocaleDateString("en-GB")}
                          </span>
                          <span data-testid={`seats-${event.id}`}>
                            Seats: {event.availableSeats} / {event.totalSeats}
                          </span>
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-col items-start gap-2 sm:items-end">
                        <div className="text-left sm:text-right">
                          <span className="block text-xs text-slate-500">
                            Base: BDT {event.basePriceBdt}
                          </span>
                          <span className="text-lg font-bold text-teal-700">
                            BDT {previewPrice}
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={soldOut || submitting}
                          onClick={() => void handleBookTicket(event.id)}
                          data-testid={`book-btn-${event.id}`}
                          className="min-h-11 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-slate-300"
                        >
                          {soldOut ? "Sold Out" : "Book Ticket"}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Bookings & Notifications */}
          <div className="mt-8 grid gap-6 sm:grid-cols-2">
            <section
              aria-labelledby="bookings-heading"
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <h3 id="bookings-heading" className="mb-3 text-base font-semibold text-slate-900">
                My Confirmed Tickets
              </h3>
              {bookings.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No tickets booked yet for the selected user.
                </p>
              ) : (
                <ul className="space-y-2.5" id="bookings-list">
                  {bookings.map((b) => (
                    <li
                      key={b.id}
                      className="rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between font-semibold text-slate-900">
                        <span>{b.id}</span>
                        <span className="text-teal-700">BDT {b.finalPriceBdt}</span>
                      </div>
                      <p className="mt-1 text-slate-600">
                        Event: {b.eventId} &middot; Tier: {b.pricingTier} &middot;{" "}
                        {b.status}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section
              aria-labelledby="notifications-heading"
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <h3
                id="notifications-heading"
                className="mb-3 text-base font-semibold text-slate-900"
              >
                Notification Log
              </h3>
              {notifications.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No alerts dispatched for the selected user yet.
                </p>
              ) : (
                <ul className="space-y-2.5" id="notifications-list">
                  {notifications.map((n) => (
                    <li
                      key={n.id}
                      className="rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between font-semibold text-slate-900">
                        <span>{n.subject}</span>
                        <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px]">
                          {n.channel}
                        </span>
                      </div>
                      <p className="mt-1 text-slate-600">{n.message}</p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </section>

        {/* Right Column: Register User + Create Event Forms */}
        <aside className="space-y-6">
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 id="register-heading" className="mb-3 text-base font-semibold text-slate-900">
              Register New Account
            </h2>
            <form
              aria-labelledby="register-heading"
              onSubmit={(e) => void handleRegisterUser(e)}
              className="space-y-3"
            >
              <div className="flex flex-col gap-1">
                <label htmlFor="reg-name" className="text-xs font-medium text-slate-700">
                  Full Name
                </label>
                <input
                  id="reg-name"
                  name="name"
                  type="text"
                  required
                  minLength={2}
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="e.g., Tanvir Ahmed"
                  className="min-h-11 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="reg-email" className="text-xs font-medium text-slate-700">
                  Campus Email
                </label>
                <input
                  id="reg-email"
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="tanvir@student.ruet.ac.bd"
                  className="min-h-11 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="reg-role" className="text-xs font-medium text-slate-700">
                  Role
                </label>
                <select
                  id="reg-role"
                  name="role"
                  value={regRole}
                  onChange={(e) => setRegRole(e.target.value as UserRole)}
                  className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="STUDENT">STUDENT</option>
                  <option value="ORGANIZER">ORGANIZER</option>
                  <option value="ADMIN">ADMIN</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="min-h-11 w-full rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:bg-slate-400"
              >
                Register Account
              </button>
            </form>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2
              id="create-event-heading"
              className="mb-1 text-base font-semibold text-slate-900"
            >
              Create Campus Event
            </h2>
            <p className="mb-3 text-xs text-slate-500">
              Requires active account with ORGANIZER or ADMIN role.
            </p>
            <form
              aria-labelledby="create-event-heading"
              onSubmit={(e) => void handleCreateEvent(e)}
              className="space-y-3"
            >
              <div className="flex flex-col gap-1">
                <label htmlFor="evt-title" className="text-xs font-medium text-slate-700">
                  Event Title
                </label>
                <input
                  id="evt-title"
                  name="title"
                  type="text"
                  required
                  minLength={3}
                  value={evtTitle}
                  onChange={(e) => setEvtTitle(e.target.value)}
                  placeholder="RUET AI Symposium"
                  className="min-h-11 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="evt-desc" className="text-xs font-medium text-slate-700">
                  Description
                </label>
                <textarea
                  id="evt-desc"
                  name="description"
                  rows={2}
                  value={evtDesc}
                  onChange={(e) => setEvtDesc(e.target.value)}
                  placeholder="Talks and poster session"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="evt-venue" className="text-xs font-medium text-slate-700">
                  Venue
                </label>
                <input
                  id="evt-venue"
                  name="venue"
                  type="text"
                  required
                  value={evtVenue}
                  onChange={(e) => setEvtVenue(e.target.value)}
                  placeholder="Auditorium"
                  className="min-h-11 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="evt-date" className="text-xs font-medium text-slate-700">
                  Event Date &amp; Time
                </label>
                <input
                  id="evt-date"
                  name="eventDate"
                  type="datetime-local"
                  required
                  value={evtDate}
                  onChange={(e) => setEvtDate(e.target.value)}
                  className="min-h-11 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label htmlFor="evt-price" className="text-xs font-medium text-slate-700">
                    Base Price (BDT)
                  </label>
                  <input
                    id="evt-price"
                    name="basePriceBdt"
                    type="number"
                    min={0}
                    required
                    value={evtPrice}
                    onChange={(e) => setEvtPrice(e.target.value)}
                    className="min-h-11 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="evt-seats" className="text-xs font-medium text-slate-700">
                    Total Seats
                  </label>
                  <input
                    id="evt-seats"
                    name="totalSeats"
                    type="number"
                    min={1}
                    required
                    value={evtSeats}
                    onChange={(e) => setEvtSeats(e.target.value)}
                    className="min-h-11 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="min-h-11 w-full rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:bg-slate-400"
              >
                Publish Event
              </button>
            </form>
          </section>
        </aside>
      </div>
    </div>
  );
}
