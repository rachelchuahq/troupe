import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { TroupeProvider } from './context/TroupeContext';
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

export const App: React.FC = () => {
  return (
    <TroupeProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Navigate to="/welcome" replace />} />
          <Route path="/welcome" element={<OnboardingPage />} />
          <Route path="/auth" element={<AuthPage />} />
          <Route path="/trips" element={<MyTripsPage />} />
          <Route path="/trips/new" element={<CreateTripPage />} />
          <Route path="/trip" element={<TripOverviewPage />} />
          <Route path="/itinerary" element={<ItineraryPage />} />
          <Route path="/itinerary/flight/:stopId" element={<FlightDetailsPage />} />
          <Route path="/itinerary/stay/:stayId" element={<HotelDetailsPage />} />
          <Route path="/suggestions" element={<SuggestionsPage />} />
          <Route path="/payments" element={<Navigate to="/expenses?tab=payments" replace />} />
          <Route path="/expenses" element={<ExpensesPage />} />
          <Route path="/expenses/new" element={<AddExpensePage />} />
          <Route path="/expenses/:expenseId/edit" element={<AddExpensePage />} />
          <Route path="/transactions" element={<TransactionsPage />} />
          <Route path="/members" element={<MembersPage />} />
          <Route path="/members/:memberId" element={<MemberDetailPage />} />
          <Route path="/invite" element={<InvitePage />} />
          <Route path="/responsibilities" element={<ResponsibilitiesPage />} />
          <Route path="/reminders" element={<RemindersPage />} />
          <Route path="/announcements" element={<AnnouncementsPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="*" element={<Navigate to="/trip" replace />} />
        </Routes>
      </BrowserRouter>
    </TroupeProvider>
  );
};

export default App;
