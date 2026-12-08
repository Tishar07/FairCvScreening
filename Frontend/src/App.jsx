import { Routes, Route } from "react-router-dom";

import AuthPage from  "./Pages/AuthPage"
import DashboardPage from "./Pages/DashboardPage"
import ReviewCVPage from "./Pages/ReviewCvPage";
import ManageJobPage from "./Pages/ManageJobPage";
import { ToastContainer } from "react-toastify";
import { useTheme } from "./Hooks/useTheme";

function App() {
  const { theme } = useTheme();

  return (
    <>
    <Routes>
      <Route path="/" element={<DashboardPage/>}/>
      <Route path="/Auth" element={<AuthPage/>}/>
      <Route path="/ReviewCV" element={<ReviewCVPage/>}/>
      <Route path="/ManageJob" element={<ManageJobPage/>}/>
      
    </Routes>    

    <ToastContainer
      position="top-right"
      autoClose={3000}
      theme={theme}
      closeOnClick
    />
    
    </>


  )
}

export default App
