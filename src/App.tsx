import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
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

export const App: React.FC = () => {
  return (
    <TroupeProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Navigate to="/welcome" replace />} />
          <Route path="/welcome" element={<OnboardingPage />} />
          <Route path="/auth" element={<AuthPage />} />
          <Route path="/trips" element={<RequireAuth><MyTripsPage /></RequireAuth>} />
          <Route path="/trips/new" element={<RequireAuth><CreateTripPage /></RequireAuth>} />
          <Route path="/trip" element={<RequireAuth><TripOverviewPage /></RequireAuth>} />
          <Route path="/itinerary" element={<RequireAuth><ItineraryPage /></RequireAuth>} />
          <Route path="/itinerary/flight/:stopId" element={<RequireAuth><FlightDetailsPage /></RequireAuth>} />
          <Route path="/itinerary/stay/:stayId" element={<RequireAuth><HotelDetailsPage /></RequireAuth>} />
          <Route path="/suggestions" element={<RequireAuth><SuggestionsPage /></RequireAuth>} />
          <Route path="/payments" element={<Navigate to="/expenses?tab=payments" replace />} />
          <Route path="/expenses" element={<RequireAuth><ExpensesPage /></RequireAuth>} />
          <Route path="/expenses/new" element={<RequireAuth><AddExpensePage /></RequireAuth>} />
          <Route path="/expenses/:expenseId/edit" element={<RequireAuth><AddExpensePage /></RequireAuth>} />
          <Route path="/transactions" element={<RequireAuth><TransactionsPage /></RequireAuth>} />
          <Route path="/members" element={<RequireAuth><MembersPage /></RequireAuth>} />
          <Route path="/members/:memberId" element={<RequireAuth><MemberDetailPage /></RequireAuth>} />
          <Route path="/invite" element={<RequireAuth><InvitePage /></RequireAuth>} />
          <Route path="/responsibilities" element={<RequireAuth><ResponsibilitiesPage /></RequireAuth>} />
          <Route path="/reminders" element={<RequireAuth><RemindersPage /></RequireAuth>} />
          <Route path="/announcements" element={<RequireAuth><AnnouncementsPage /></RequireAuth>} />
          <Route path="/profile" element={<RequireAuth><ProfilePage /></RequireAuth>} />
          <Route path="*" element={<Navigate to="/welcome" replace />} />
        </Routes>
      </BrowserRouter>
    </TroupeProvider>
  );
};

export default App;
