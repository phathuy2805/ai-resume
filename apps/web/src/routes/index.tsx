import { createBrowserRouter, Navigate } from 'react-router-dom';
import AuthLayout from '@/components/layout/AuthLayout';
import CandidateLayout from '@/components/layout/CandidateLayout';
import HrLayout from '@/components/layout/HrLayout';
import ForgotPasswordPage from '@/pages/auth/ForgotPasswordPage';
import LoginPage from '@/pages/auth/LoginPage';
import RegisterPage from '@/pages/auth/RegisterPage';
import CandidateApplicationsPage from '@/pages/candidate/CandidateApplicationsPage';
import CandidateFeedbackPlaceholderPage from '@/pages/candidate/CandidateFeedbackPlaceholderPage';
import CandidateInterviewPlaceholderPage from '@/pages/candidate/CandidateInterviewPlaceholderPage';
import CandidateJobsPage from '@/pages/candidate/CandidateJobsPage';
import CandidateJobDetailPage from '@/pages/candidate/CandidateJobDetailPage';
import CompanyPage from '@/pages/CompanyPage';
import NotFoundPage from '@/pages/NotFoundPage';
import ProfilePage from '@/pages/ProfilePage';
import HRApplicationDetailPage from '@/pages/hr/HRApplicationDetailPage';
import HRCandidatesPage from '@/pages/hr/HRCandidatesPage';
import HRCompanySettingsPage from '@/pages/hr/HRCompanySettingsPage';
import HRCreateJobPage from '@/pages/hr/HRCreateJobPage';
import HREditJobPage from '@/pages/hr/HREditJobPage';
import HRJobDetailPage from '@/pages/hr/HRJobDetailPage';
import HRJobsPage from '@/pages/hr/HRJobsPage';
import HRStatsPage from '@/pages/hr/HRStatsPage';
import { GuestRoute, ProtectedRoute } from './guards';

export const router = createBrowserRouter([
  { path: '/', element: <Navigate to="/login" replace /> },
  {
    element: <GuestRoute />,
    children: [
      {
        element: <AuthLayout />,
        children: [
          { path: 'login', element: <LoginPage /> },
          { path: 'register', element: <RegisterPage /> },
          { path: 'forgot-password', element: <ForgotPasswordPage /> },
        ],
      },
    ],
  },
  {
    element: <ProtectedRoute allowedRoles={['HR']} />,
    children: [
      {
        path: 'hr',
        element: <HrLayout />,
        children: [
          { index: true, element: <Navigate to="jobs" replace /> },
          { path: 'jobs', element: <HRJobsPage /> },
          { path: 'candidates', element: <HRCandidatesPage /> },
          { path: 'jobs/:jobId/candidates', element: <HRCandidatesPage /> },
          { path: 'applications/:id', element: <HRApplicationDetailPage /> },
          { path: 'stats', element: <HRStatsPage /> },
          { path: 'company', element: <HRCompanySettingsPage /> },
          { path: 'account', element: <ProfilePage /> },
          { path: 'jobs/new', element: <HRCreateJobPage /> },
          { path: 'jobs/:id', element: <HRJobDetailPage /> },
          { path: 'jobs/:id/edit', element: <HREditJobPage /> },
        ],
      },
    ],
  },
  {
    path: 'candidate',
    element: <CandidateLayout />,
    children: [
      { index: true, element: <Navigate to="jobs" replace /> },
      { path: 'jobs', element: <CandidateJobsPage /> },
      { path: 'jobs/:id', element: <CandidateJobDetailPage /> },
      {
        element: <ProtectedRoute allowedRoles={['CANDIDATE']} />,
        children: [
          { path: 'applications', element: <CandidateApplicationsPage /> },
          { path: 'applications/:id/feedback', element: <CandidateFeedbackPlaceholderPage /> },
          { path: 'interviews/:id', element: <CandidateInterviewPlaceholderPage /> },
          { path: 'account', element: <ProfilePage /> },
        ],
      },
    ],
  },
  {
    // Trang giới thiệu công ty, công khai, dùng chung layout với trang ứng viên.
    path: 'company',
    element: <CandidateLayout />,
    children: [{ index: true, element: <CompanyPage /> }],
  },
  { path: '*', element: <NotFoundPage /> },
]);
