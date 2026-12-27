import { lazy, Suspense } from 'react';
import { Outlet, Route, Routes } from 'react-router-dom';
import { AuthProvider, LocationProvider, ToastProvider } from './context/AppContext';
import { PublicLayout, ScrollToTop } from './components/Layout';
import { PageLoader } from './components/ui';
const HomePage = lazy(() => import('./pages/HomePage'));
const LandingPage = lazy(() => import('./pages/LandingPage').then((m) => ({ default: m.LandingPage })));
const DiscountsPage = lazy(() => import('./pages/DiscountsPage').then((m) => ({ default: m.DiscountsPage })));

const ExplorePage = lazy(() => import('./pages/DiscoverPages').then((m) => ({ default: m.ExplorePage })));
const CategoriesPage = lazy(() => import('./pages/DiscoverPages').then((m) => ({ default: m.CategoriesPage })));
const BusinessesPage = lazy(() => import('./pages/DiscoverPages').then((m) => ({ default: m.BusinessesPage })));
const LoginPage = lazy(() => import('./pages/AuthPages').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import('./pages/AuthPages').then((m) => ({ default: m.RegisterPage })));
const AboutPage = lazy(() => import('./pages/StaticPages').then((m) => ({ default: m.AboutPage })));
const ContactPage = lazy(() => import('./pages/StaticPages').then((m) => ({ default: m.ContactPage })));
const LegalPage = lazy(() => import('./pages/StaticPages').then((m) => ({ default: m.LegalPage })));
const NotFoundPage = lazy(() => import('./pages/StaticPages').then((m) => ({ default: m.NotFoundPage })));
const RequestBoardPage = lazy(() => import('./pages/RequestPages').then((m) => ({ default: m.RequestBoardPage })));
const RequestDetailPage = lazy(() => import('./pages/RequestPages').then((m) => ({ default: m.RequestDetailPage })));
const RequestNewPage = lazy(() => import('./pages/RequestPages').then((m) => ({ default: m.RequestNewPage })));
const BillingReturnPage = lazy(() => import('./pages/BillingReturnPage'));


const SearchPage = lazy(() => import('./pages/SearchPage'));
const BusinessPage = lazy(() => import('./pages/BusinessPage'));
const PricingPage = lazy(() => import('./pages/PricingPage'));
const DashboardOverview = lazy(() => import('./pages/DashboardPages').then((m) => ({ default: m.DashboardOverview })));
const FavouritesPage = lazy(() => import('./pages/DashboardPages').then((m) => ({ default: m.FavouritesPage })));
const SearchHistoryPage = lazy(() => import('./pages/DashboardPages').then((m) => ({ default: m.SearchHistoryPage })));
const SettingsPage = lazy(() => import('./pages/DashboardPages').then((m) => ({ default: m.SettingsPage })));
const OwnerDashboard = lazy(() => import('./pages/OwnerPages').then((m) => ({ default: m.OwnerDashboard })));
const OwnerFormPage = lazy(() => import('./pages/OwnerPages').then((m) => ({ default: m.OwnerFormPage })));
const AdminPage = lazy(() => import('./pages/AdminPage'));

function LayoutRoute() {
  return (
    <PublicLayout>
      <Outlet />
    </PublicLayout>
  );
}

function RouteFallback() {
  return (
    <div className="grid min-h-[60vh] place-items-center bg-ink">
      <PageLoader />
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <LocationProvider>
          <ScrollToTop />
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              <Route element={<LayoutRoute />}>
                <Route path="/" element={<LandingPage />} />
              <Route path="/stores" element={<HomePage />} />
                <Route path="/explore" element={<ExplorePage />} />
                <Route path="/categories" element={<CategoriesPage />} />
                <Route path="/businesses" element={<BusinessesPage />} />
                <Route path="/search" element={<SearchPage />} />
                <Route path="/discounts" element={<DiscountsPage />} />
                <Route path="/business/:slug" element={<BusinessPage />} />
                <Route path="/pricing" element={<PricingPage />} />
                <Route path="/about" element={<AboutPage />} />
                <Route path="/contact" element={<ContactPage />} />
                <Route path="/privacy" element={<LegalPage kind="privacy" />} />
                <Route path="/terms" element={<LegalPage kind="terms" />} />
                <Route path="/cookies" element={<LegalPage kind="cookies" />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/billing/return" element={<BillingReturnPage />} />

                <Route path="/dashboard" element={<DashboardOverview />} />
                <Route path="/dashboard/favourites" element={<FavouritesPage />} />
                <Route path="/dashboard/history" element={<SearchHistoryPage />} />
                <Route path="/dashboard/settings" element={<SettingsPage />} />

                <Route path="/owner" element={<OwnerDashboard />} />
                <Route path="/owner/new" element={<OwnerFormPage />} />
                <Route path="/owner/:id/edit" element={<OwnerFormPage />} />

                <Route path="/requests" element={<RequestBoardPage />} />
                <Route path="/requests/new" element={<RequestNewPage />} />
                <Route path="/requests/:id" element={<RequestDetailPage />} />

                <Route path="/admin/*" element={<AdminPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Routes>
          </Suspense>
        </LocationProvider>
      </AuthProvider>
    </ToastProvider>
  );
}