import { createBrowserRouter } from 'react-router'
import { PublicLayout } from './components/layout/PublicLayout'
import { DashboardLayout } from './components/layout/DashboardLayout'
import { RoleGuard } from './components/guards/RoleGuard'
import HomePage from './pages/public/HomePage'
import PublicPlaceholderPage from './pages/public/PublicPlaceholderPage'
import LoginPage from './pages/auth/LoginPage'
import RegisterPage from './pages/auth/RegisterPage'
import ForgotPasswordPage from './pages/auth/ForgotPasswordPage'
import ResetPasswordPage from './pages/auth/ResetPasswordPage'
import StudentDashboardPage from './pages/student/DashboardPage'
import TeacherDashboardPage from './pages/teacher/DashboardPage'
import TeacherProfilePage from './pages/teacher/ProfilePage'
import TeacherCoursesPage from './pages/teacher/CoursesPage'
import CourseFormPage from './pages/teacher/CourseFormPage'
import CurriculumPage from './pages/teacher/CurriculumPage'
import QuizPage from './pages/teacher/QuizPage'
import ReviewPage from './pages/teacher/ReviewPage'
import NotificationsPage from './pages/teacher/NotificationsPage'
import AdminDashboardPage from './pages/admin/DashboardPage'
import AdminUsersPage from './pages/admin/UsersPage'
import AdminUserDetailPage from './pages/admin/UserDetailPage'
import AdminReviewQueuePage from './pages/admin/ReviewQueuePage'
import AdminCourseReviewPage from './pages/admin/AdminCourseReviewPage'
import AdminCoursesPage from './pages/admin/AdminCoursesPage'
import AdminCourseDetailPage from './pages/admin/AdminCourseDetailPage'
import AdminCategoriesPage from './pages/admin/AdminCategoriesPage'
import AdminPackagesPage from './pages/admin/AdminPackagesPage'
import NotFoundPage from './pages/NotFoundPage'
import ForbiddenPage from './pages/ForbiddenPage'

export const router = createBrowserRouter([
  {
    element: <PublicLayout />,
    children: [
      { path: '/', element: <HomePage /> },
      {
        path: '/katalog',
        element: (
          <PublicPlaceholderPage
            title="Katalog Kursus"
            description="Daftar, pencarian, dan filter kursus sedang disiapkan."
          />
        ),
      },
      {
        path: '/kursus/:slug',
        element: (
          <PublicPlaceholderPage
            title="Detail Kursus"
            description="Halaman detail kursus sedang disiapkan."
          />
        ),
      },
      {
        path: '/langganan',
        element: (
          <PublicPlaceholderPage
            title="Paket Langganan"
            description="Halaman pembelian paket langganan sedang disiapkan."
          />
        ),
      },
      { path: '/masuk', element: <LoginPage /> },
      { path: '/daftar', element: <RegisterPage /> },
      { path: '/lupa-password', element: <ForgotPasswordPage /> },
      { path: '/reset-password', element: <ResetPasswordPage /> },
    ],
  },
  {
    element: <RoleGuard allow={['student']} />,
    children: [
      {
        path: '/siswa',
        element: <DashboardLayout />,
        children: [{ index: true, element: <StudentDashboardPage /> }],
      },
    ],
  },
  {
    element: <RoleGuard allow={['teacher']} />,
    children: [
      {
        path: '/guru',
        element: <DashboardLayout />,
        children: [
          { index: true, element: <TeacherDashboardPage /> },
          { path: 'profil', element: <TeacherProfilePage /> },
          { path: 'kursus', element: <TeacherCoursesPage /> },
          { path: 'kursus/baru', element: <CourseFormPage /> },
          { path: 'kursus/:id/edit', element: <CourseFormPage /> },
          { path: 'kursus/:id/kurikulum', element: <CurriculumPage /> },
          { path: 'kursus/:id/kuis', element: <QuizPage /> },
          { path: 'kursus/:id/review', element: <ReviewPage /> },
          { path: 'notifikasi', element: <NotificationsPage /> },
        ],
      },
    ],
  },
  {
    element: <RoleGuard allow={['admin']} />,
    children: [
      {
        path: '/admin',
        element: <DashboardLayout />,
        children: [
          { index: true, element: <AdminDashboardPage /> },
          { path: 'pengguna', element: <AdminUsersPage /> },
          { path: 'pengguna/:id', element: <AdminUserDetailPage /> },
          { path: 'review', element: <AdminReviewQueuePage /> },
          { path: 'review/:id', element: <AdminCourseReviewPage /> },
          { path: 'kursus', element: <AdminCoursesPage /> },
          { path: 'kursus/:id', element: <AdminCourseDetailPage /> },
          { path: 'kategori', element: <AdminCategoriesPage /> },
          { path: 'paket', element: <AdminPackagesPage /> },
        ],
      },
    ],
  },
  { path: '/403', element: <ForbiddenPage /> },
  { path: '*', element: <NotFoundPage /> },
])
