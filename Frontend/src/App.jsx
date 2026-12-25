import { Routes, Route, Navigate } from "react-router-dom";

import AuthPage from "./Pages/AuthPage";
import UnauthorisedPage from "./Pages/UnauthorisedPage";
import DashboardPage from "./Pages/DashboardPage";
import ReviewCVPage from "./Pages/ReviewCvPage";
import ManageJobPage from "./Pages/ManageJobPage";
import ManageApplicationsPage from "./Pages/ManageApplicationsPage";
import ManageSkillsPage from "./Pages/ManageSkillsPage";
import ManageDepartmentsPage from "./Pages/ManageDepartmentsPage";
import ViewHistoryPage from "./Pages/ViewHistoryPage";
import ProtectedRoute from "./Components/ProtectedRoute";
import { ToastContainer } from "react-toastify";
import { useTheme } from "./Hooks/useTheme";

function App() {
  const { theme } = useTheme();

  return (
    <>
      <Routes>
        <Route path="/Auth" element={<AuthPage />} />
        <Route path="/Unauthorised" element={<UnauthorisedPage />} />
        <Route path="/Unauthorized" element={<Navigate to="/Unauthorised" replace />} />

        <Route element={<ProtectedRoute />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/ReviewCV" element={<ReviewCVPage />} />
          <Route path="/ManageJob" element={<ManageJobPage />} />
          <Route path="/ManageApplications" element={<ManageApplicationsPage />} />
          <Route path="/ManageSkills" element={<ManageSkillsPage />} />
          <Route path="/ManageDepartments" element={<ManageDepartmentsPage />} />
          <Route path="/AuditLog" element={<ViewHistoryPage />} />
          <Route path="/ViewHistory" element={<Navigate to="/AuditLog" replace />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      <ToastContainer
        position="top-right"
        autoClose={3000}
        theme={theme}
        closeOnClick
      />
    </>
  );
}

export default App;
