import { createBrowserRouter } from 'react-router'
import { PublicLayout } from './components/layout/PublicLayout'
import { DashboardLayout } from './components/layout/DashboardLayout'
import { RoleGuard } from './components/guards/RoleGuard'
import HomePage from './pages/public/HomePage'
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
import NotFoundPage from './pages/NotFoundPage'
import ForbiddenPage from './pages/ForbiddenPage'

export const router = createBrowserRouter([
  {
    element: <PublicLayout />,
    children: [
      { path: '/', element: <HomePage /> },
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
        children: [{ index: true, element: <AdminDashboardPage /> }],
      },
    ],
  },
  { path: '/403', element: <ForbiddenPage /> },
  { path: '*', element: <NotFoundPage /> },
])
