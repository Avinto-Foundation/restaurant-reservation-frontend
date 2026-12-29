import { lazy, Suspense, type ReactNode } from 'react'
import { createBrowserRouter, RouterProvider, type RouteObject } from 'react-router'
import { AuthProvider } from './auth/AuthProvider'
import { RequireRole } from './auth/RequireRole'
import { HoldKeeper } from './booking/HoldKeeper'
import { Button, ButtonLink } from './components/Button'
import { Layout } from './components/Layout'
import { MessagePage } from './components/MessagePage'
import { BookingPage } from './pages/BookingPage'
import { CheckoutPage } from './pages/CheckoutPage'
import { HomePage } from './pages/HomePage'
import { LoginPage } from './pages/LoginPage'
import { ManagedBooking } from './pages/ManagedBooking'
import { MyBookingsPage } from './pages/MyBookingsPage'
import { PaymentOfferPage } from './pages/PaymentOfferPage'
import { PaymentReturnPage } from './pages/PaymentReturnPage'
import { RegisterPage } from './pages/RegisterPage'
import { RestaurantPage } from './pages/RestaurantPage'
import { RestaurantSetupPage } from './pages/RestaurantSetupPage'
import { RestaurantsPage } from './pages/RestaurantsPage'

// The big pages load when somebody opens them, so the home page starts faster.
const LayoutEditorPage = lazy(async () => ({
  default: (await import('./pages/LayoutEditorPage')).LayoutEditorPage,
}))
const StaffPage = lazy(async () => ({
  default: (await import('./pages/StaffPage')).StaffPage,
}))
const TablesPage = lazy(async () => ({
  default: (await import('./pages/TablesPage')).TablesPage,
}))
const ChangeBookingPage = lazy(async () => ({
  default: (await import('./pages/ChangeBookingPage')).ChangeBookingPage,
}))

const whenLoaded = (page: ReactNode) => (
  <Suspense
    fallback={<MessagePage title="One moment" text="Setting the tables." sticker="held" />}
  >
    {page}
  </Suspense>
)

const bookingPages: RouteObject[] = [
  { index: true, element: <BookingPage /> },
  { path: 'change', element: whenLoaded(<ChangeBookingPage />) },
]

const pages: RouteObject[] = [
  {
    // The editor fills the whole window and has its own top bar.
    path: '/manage/layout',
    element: (
      <RequireRole role="manager">
        {whenLoaded(<LayoutEditorPage />)}
      </RequireRole>
    ),
  },
  {
    // Made for a tablet, with its own top bar.
    path: '/staff',
    element: (
      <RequireRole role="staff">
        {whenLoaded(<StaffPage />)}
      </RequireRole>
    ),
  },
  // The booking pages have a small header of their own.
  { path: '/restaurants/:slug/tables', element: whenLoaded(<TablesPage />) },
  { path: '/restaurants/:slug/checkout', element: <CheckoutPage /> },
  {
    path: '/bookings/:reference',
    element: <ManagedBooking by="account" />,
    children: bookingPages,
  },
  // The link from an email opens only its own booking, without a login.
  {
    path: '/bookings/link/:token',
    element: <ManagedBooking by="link" />,
    children: bookingPages,
  },
  { path: '/payments/offer/:token', element: <PaymentOfferPage /> },
  { path: '/payments/return/:reference', element: <PaymentReturnPage /> },
  {
    element: <Layout />,
    children: [
      { path: '/', element: <HomePage /> },
      { path: '/restaurants', element: <RestaurantsPage /> },
      { path: '/restaurants/:slug', element: <RestaurantPage /> },
      { path: '/bookings', element: <MyBookingsPage /> },
      { path: '/login', element: <LoginPage /> },
      { path: '/register', element: <RegisterPage /> },
      {
        path: '/manage/restaurant',
        element: (
          <RequireRole role="manager">
            <RestaurantSetupPage />
          </RequireRole>
        ),
      },
      {
        path: '*',
        element: (
          <MessagePage
            title="This table does not exist"
            text="The page you are looking for is not here."
            sticker="small"
          >
            <ButtonLink to="/">Go to the home page</ButtonLink>
          </MessagePage>
        ),
      },
    ],
  },
]

/** For example no connection, or a page file that an update has replaced. */
const problem = (
  <MessagePage
    title="This page did not open"
    text="Check your connection, then try again."
    sticker="held"
  >
    <Button onClick={() => window.location.reload()}>Try again</Button>
  </MessagePage>
)

const router = createBrowserRouter([
  { element: <HoldKeeper />, errorElement: problem, children: pages },
])

export default function App() {
  return (
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>
  )
}
