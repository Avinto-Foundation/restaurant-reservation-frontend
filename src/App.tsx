import { createBrowserRouter, RouterProvider } from 'react-router'
import { AuthProvider } from './auth/AuthProvider'
import { RequireRole } from './auth/RequireRole'
import { ButtonLink } from './components/Button'
import { Layout } from './components/Layout'
import { MessagePage } from './components/MessagePage'
import { HomePage } from './pages/HomePage'
import { LayoutEditorPage } from './pages/LayoutEditorPage'
import { LoginPage } from './pages/LoginPage'
import { RegisterPage } from './pages/RegisterPage'
import { RestaurantSetupPage } from './pages/RestaurantSetupPage'
import { RestaurantsPage } from './pages/RestaurantsPage'

const router = createBrowserRouter([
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
    element: <Layout />,
    children: [
      { path: '/', element: <HomePage /> },
      { path: '/restaurants', element: <RestaurantsPage /> },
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
])

export default function App() {
  return (
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>
  )
}
