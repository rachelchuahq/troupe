import React from 'react';
import { BrowserRouter, Navigate, Route, Routes, useSearchParams } from 'react-router-dom';
import { TroupeProvider, useTroupe } from './context/TroupeContext';
import { AuthPage } from './pages/AuthPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { MyTripsPage } from './pages/MyTripsPage';
import { CreateTripPage } from './pages/CreateTripPage';
import { TripOverviewPage } from './pages/TripOverviewPage';
import { ItineraryPage } from './pages/ItineraryPage';
import { FlightDetailsPage } from './pages/FlightDetailsPage';
import { HotelDetailsPage } from './pages/HotelDetailsPage';
import { SuggestionsPage } from './pages/SuggestionsPage';
import { ExpensesPage } from './pages/ExpensesPage';
import { AddExpensePage } from './pages/AddExpensePage';
import { TransactionsPage } from './pages/TransactionsPage';
import { MembersPage } from './pages/MembersPage';
import { MemberDetailPage } from './pages/MemberDetailPage';
import { InvitePage } from './pages/InvitePage';
import { ResponsibilitiesPage } from './pages/ResponsibilitiesPage';
import { RemindersPage } from './pages/RemindersPage';
import { AnnouncementsPage } from './pages/AnnouncementsPage';
import { ProfilePage } from './pages/ProfilePage';

const RequireAuth: React.FC<{ children: React.ReactElement }> = ({ children }) => {
  const { isAuthenticated } = useTroupe();
  if (!isAuthenticated) {
    return <Navigate to="/welcome" replace />;
  }
  return children;
};

const RequireTrip: React.FC<{ children: React.ReactElement }> = ({ children }) => {
  const { isAuthenticated, trips } = useTroupe();
  if (!isAuthenticated) {
    return <Navigate to="/welcome" replace />;
  }
  if (trips.length === 0) {
    return <Navigate to="/trips" replace />;
  }
  return children;
};

const HomeRedirect: React.FC = () => {
  const { isAuthenticated, trips } = useTroupe();
  if (!isAuthenticated) {
    return <Navigate to="/welcome" replace />;
  }
  return <Navigate to={trips.length > 0 ? '/trip' : '/trips'} replace />;
};

const RedirectIfAuthed: React.FC<{ children: React.ReactElement }> = ({ children }) => {
  const { isAuthenticated, trips } = useTroupe();
  const [searchParams] = useSearchParams();
  if (isAuthenticated && !searchParams.get('invite')) {
    return <Navigate to={trips.length > 0 ? '/trip' : '/trips'} replace />;
  }
  return children;
};

export const App: React.FC = () => {
  return (
    <TroupeProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<HomeRedirect />} />
          <Route path="/welcome" element={<RedirectIfAuthed><OnboardingPage /></RedirectIfAuthed>} />
          <Route path="/auth" element={<RedirectIfAuthed><AuthPage /></RedirectIfAuthed>} />
          <Route path="/trips" element={<RequireAuth><MyTripsPage /></RequireAuth>} />
          <Route path="/trips/new" element={<CreateTripPage />} />
          <Route path="/trip" element={<RequireTrip><TripOverviewPage /></RequireTrip>} />
          <Route path="/itinerary" element={<RequireTrip><ItineraryPage /></RequireTrip>} />
          <Route path="/itinerary/flight/:stopId" element={<RequireTrip><FlightDetailsPage /></RequireTrip>} />
          <Route path="/itinerary/stay/:stayId" element={<RequireTrip><HotelDetailsPage /></RequireTrip>} />
          <Route path="/suggestions" element={<RequireTrip><SuggestionsPage /></RequireTrip>} />
          <Route path="/payments" element={<Navigate to="/expenses?tab=payments" replace />} />
          <Route path="/expenses" element={<RequireTrip><ExpensesPage /></RequireTrip>} />
          <Route path="/expenses/new" element={<RequireTrip><AddExpensePage /></RequireTrip>} />
          <Route path="/expenses/:expenseId/edit" element={<RequireTrip><AddExpensePage /></RequireTrip>} />
          <Route path="/transactions" element={<RequireTrip><TransactionsPage /></RequireTrip>} />
          <Route path="/members" element={<RequireTrip><MembersPage /></RequireTrip>} />
          <Route path="/members/:memberId" element={<RequireTrip><MemberDetailPage /></RequireTrip>} />
          <Route path="/invite" element={<RequireTrip><InvitePage /></RequireTrip>} />
          <Route path="/responsibilities" element={<RequireTrip><ResponsibilitiesPage /></RequireTrip>} />
          <Route path="/reminders" element={<RequireTrip><RemindersPage /></RequireTrip>} />
          <Route path="/announcements" element={<RequireTrip><AnnouncementsPage /></RequireTrip>} />
          <Route path="/profile" element={<RequireAuth><ProfilePage /></RequireAuth>} />
          <Route path="*" element={<Navigate to="/welcome" replace />} />
        </Routes>
      </BrowserRouter>
    </TroupeProvider>
  );
};

export default App;
