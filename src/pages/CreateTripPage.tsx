import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { useTroupe } from '../context/TroupeContext';
import { COUNTRIES } from '../data/countries';
import { addDays, formatCountdownLabel, openDatePicker, toIsoDateString } from '../lib/dateUtils';

export const CreateTripPage: React.FC = () => {
  const { trips, isAuthenticated, createTrip } = useTroupe();
  const navigate = useNavigate();

  const [title, setTitle] = useState('');
  const [destination, setDestination] = useState('Philippines');
  const [startDate, setStartDate] = useState(() => toIsoDateString(addDays(new Date(), 7)));
  const [endDate, setEndDate] = useState(() => toIsoDateString(addDays(new Date(), 13)));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const payload = {
      title,
      destination,
      startDate,
      endDate,
      totalExpected: 0,
    };
    if (!isAuthenticated) {
      sessionStorage.setItem('troupe_pending_trip', JSON.stringify(payload));
      navigate('/auth?next=/invite');
      return;
    }
    createTrip(payload);
    navigate('/invite');
  };

  return (
    <AppShell backTo={isAuthenticated ? '/trips' : '/welcome'} pageTitle="Create trip" hideBottomNav>
      <section className="flex flex-col gap-xs">
        <h1 className="font-headline text-headline-lg text-on-surface">
          Start a new trip
        </h1>
        <p className="font-body text-body-md text-on-surface-variant">
          You’ll be the trip Admin and can invite travelers right away.
        </p>
      </section>

      <form
        onSubmit={handleSubmit}
        className="rounded-lg bg-surface-container-lowest border border-outline-variant p-xl flex flex-col gap-lg"
      >
        <div className="flex flex-col gap-xs">
          <label htmlFor="trip-title" className="font-label text-label-lg text-on-surface">
            Trip name
          </label>
          <input
            id="trip-title"
            required
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Lisbon Summer Week"
            className="w-full min-h-[48px] px-lg py-md rounded-md bg-surface-container-low border border-outline-variant text-on-surface font-body text-body-lg placeholder:text-on-surface-variant focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
          />
        </div>

        <div className="flex flex-col gap-xs">
          <label
            htmlFor="trip-destination"
            className="font-label text-label-lg text-on-surface"
          >
            Destination country
          </label>
          <select
            id="trip-destination"
            required
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
            className="w-full min-h-[48px] px-lg py-md rounded-md bg-surface-container-low border border-outline-variant text-on-surface font-body text-body-lg focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
          >
            <option value="" disabled>
              Select a country
            </option>
            {COUNTRIES.map((country) => (
              <option key={country} value={country}>
                {country}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-md">
          <div className="flex flex-col gap-xs">
            <label htmlFor="start-date" className="font-label text-label-md text-on-surface">
              Start date
            </label>
            <input
              id="start-date"
              type="date"
              value={startDate}
              onClick={openDatePicker}
              onChange={(e) => {
                setStartDate(e.target.value);
                if (endDate && e.target.value > endDate) {
                  setEndDate(e.target.value);
                }
              }}
              className="w-full min-h-[44px] px-md py-sm rounded-md bg-surface-container-low border border-outline-variant text-on-surface font-mono text-mono-sm cursor-pointer focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
            />
          </div>
          <div className="flex flex-col gap-xs">
            <label htmlFor="end-date" className="font-label text-label-md text-on-surface">
              End date
            </label>
            <input
              id="end-date"
              type="date"
              min={startDate}
              value={endDate}
              onClick={openDatePicker}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full min-h-[44px] px-md py-sm rounded-md bg-surface-container-low border border-outline-variant text-on-surface font-mono text-mono-sm cursor-pointer focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
            />
          </div>
        </div>
        {startDate && (
          <p className="font-mono text-mono-sm text-primary tabular-nums -mt-sm">
            Countdown: {formatCountdownLabel(startDate, endDate)}
          </p>
        )}

        <button
          type="submit"
          className="w-full inline-flex items-center justify-center min-h-[48px] px-xl py-md rounded-full bg-primary text-on-primary font-label hover:bg-primary-container active:scale-[0.98] transition-colors duration-state-change ease-state-change"
        >
          <span className="text-label-lg">Create trip &amp; invite travelers</span>
        </button>

        <div className="flex items-center justify-between gap-sm pt-xs border-t border-outline-variant">
          {trips.length > 0 ? (
            <Link
              to="/trips"
              className="font-label text-label-md text-on-surface-variant hover:text-primary transition-colors"
            >
              View my trips
            </Link>
          ) : (
            <span />
          )}
          <Link
            to={isAuthenticated ? '/trips' : '/auth'}
            className="font-label text-label-md text-primary hover:underline"
          >
            {isAuthenticated ? 'Have an invite code? Join a trip →' : 'Have an invite code? Sign up to join →'}
          </Link>
        </div>
      </form>
    </AppShell>
  );
};
