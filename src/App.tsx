import { createBrowserRouter, RouterProvider, type RouteObject } from 'react-router'
import { AuthProvider } from './auth/AuthProvider'
import { RequireRole } from './auth/RequireRole'
import { HoldKeeper } from './booking/HoldKeeper'
import { ButtonLink } from './components/Button'
import { Layout } from './components/Layout'
import { MessagePage } from './components/MessagePage'
import { BookingPage } from './pages/BookingPage'
import { ChangeBookingPage } from './pages/ChangeBookingPage'
import { CheckoutPage } from './pages/CheckoutPage'
import { HomePage } from './pages/HomePage'
import { LayoutEditorPage } from './pages/LayoutEditorPage'
import { LoginPage } from './pages/LoginPage'
import { ManagedBooking } from './pages/ManagedBooking'
import { MyBookingsPage } from './pages/MyBookingsPage'
import { PaymentOfferPage } from './pages/PaymentOfferPage'
import { PaymentReturnPage } from './pages/PaymentReturnPage'
import { RegisterPage } from './pages/RegisterPage'
import { RestaurantPage } from './pages/RestaurantPage'
import { RestaurantSetupPage } from './pages/RestaurantSetupPage'
import { RestaurantsPage } from './pages/RestaurantsPage'
import { StaffPage } from './pages/StaffPage'
import { TablesPage } from './pages/TablesPage'

const bookingPages: RouteObject[] = [
  { index: true, element: <BookingPage /> },
  { path: 'change', element: <ChangeBookingPage /> },
]

const pages: RouteObject[] = [
  {
    // The editor fills the whole window and has its own top bar.
    path: '/manage/layout',
    element: (
      <RequireRole role="manager">
        <LayoutEditorPage />
      </RequireRole>
    ),
  },
  {
    // Made for a tablet, with its own top bar.
    path: '/staff',
    element: (
      <RequireRole role="staff">
        <StaffPage />
      </RequireRole>
    ),
  },
  // The booking pages have a small header of their own.
  { path: '/restaurants/:slug/tables', element: <TablesPage /> },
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

const router = createBrowserRouter([{ element: <HoldKeeper />, children: pages }])

export default function App() {
  return (
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>
  )
}
