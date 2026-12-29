import { createBrowserRouter } from 'react-router'
import { PublicLayout } from './components/layout/PublicLayout'
import { DashboardLayout } from './components/layout/DashboardLayout'
import { RoleGuard } from './components/guards/RoleGuard'
import HomePage from './pages/public/HomePage'
import CatalogPage from './pages/public/CatalogPage'
import CourseDetailPage from './pages/public/CourseDetailPage'
import PaymentStatusPage from './pages/public/PaymentStatusPage'
import PlansPage from './pages/public/PlansPage'
import PrivacyPolicyPage from './pages/public/PrivacyPolicyPage'
import TermsPage from './pages/public/TermsPage'
import HelpPage from './pages/public/HelpPage'
import LoginPage from './pages/auth/LoginPage'
import RegisterPage from './pages/auth/RegisterPage'
import ForgotPasswordPage from './pages/auth/ForgotPasswordPage'
import ResetPasswordPage from './pages/auth/ResetPasswordPage'
import StudentDashboardPage from './pages/student/DashboardPage'
import StudentCoursesPage from './pages/student/CoursesPage'
import LearnPage from './pages/student/LearnPage'
import StudentQuizPage from './pages/student/QuizPage'
import StudentPurchaseHistoryPage from './pages/student/PurchaseHistoryPage'
import StudentSubscriptionsPage from './pages/student/StudentSubscriptionsPage'
import StudentCertificatesPage from './pages/student/StudentCertificatesPage'
import StudentReviewsPage from './pages/student/StudentReviewsPage'
import StudentNotificationsPage from './pages/student/StudentNotificationsPage'
import StudentProfilePage from './pages/student/ProfilePage'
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
import AdminTransactionsPage from './pages/admin/AdminTransactionsPage'
import AdminPaymentEventsPage from './pages/admin/AdminPaymentEventsPage'
import AdminRefundPage from './pages/admin/AdminRefundPage'
import AdminReviewsPage from './pages/admin/AdminReviewsPage'
import AdminReportsPage from './pages/admin/AdminReportsPage'
import AdminAuditLogPage from './pages/admin/AdminAuditLogPage'
import NotFoundPage from './pages/NotFoundPage'
import ForbiddenPage from './pages/ForbiddenPage'

export const router = createBrowserRouter([
  {
    element: <PublicLayout />,
    children: [
      { path: '/', element: <HomePage /> },
      { path: '/katalog', element: <CatalogPage /> },
      { path: '/kursus/:slug', element: <CourseDetailPage /> },
      { path: '/pembayaran/:orderId', element: <PaymentStatusPage /> },
      { path: '/langganan', element: <PlansPage /> },
      { path: '/kebijakan-privasi', element: <PrivacyPolicyPage /> },
      { path: '/ketentuan-penggunaan', element: <TermsPage /> },
      { path: '/bantuan', element: <HelpPage /> },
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
        children: [
          { index: true, element: <StudentDashboardPage /> },
          { path: 'kursus', element: <StudentCoursesPage /> },
          { path: 'kursus/:slug/belajar', element: <LearnPage /> },
          { path: 'kursus/:slug/kuis/:sectionId', element: <StudentQuizPage /> },
          { path: 'transaksi', element: <StudentPurchaseHistoryPage /> },
          { path: 'langganan', element: <StudentSubscriptionsPage /> },
          { path: 'sertifikat', element: <StudentCertificatesPage /> },
          { path: 'ulasan', element: <StudentReviewsPage /> },
          { path: 'notifikasi', element: <StudentNotificationsPage /> },
          { path: 'profil', element: <StudentProfilePage /> },
        ],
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
          { path: 'transaksi', element: <AdminTransactionsPage /> },
          { path: 'payment-events', element: <AdminPaymentEventsPage /> },
          { path: 'refund', element: <AdminRefundPage /> },
          { path: 'ulasan', element: <AdminReviewsPage /> },
          { path: 'laporan', element: <AdminReportsPage /> },
          { path: 'audit-log', element: <AdminAuditLogPage /> },
        ],
      },
    ],
  },
  { path: '/403', element: <ForbiddenPage /> },
  { path: '*', element: <NotFoundPage /> },
])
