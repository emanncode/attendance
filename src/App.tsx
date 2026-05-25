import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import Home from "./pages/Home";
import Admin from "./pages/Admin";
import AdminLogin from "./pages/AdminLogin";
import Employees from "./pages/Employees";

function App() {
  return (
    <Router>
      <div className="min-h-screen">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="/admin/employees" element={<Employees />} />
        </Routes>
      </div>
    </Router>
  );
}

export default App;
lso if the same csv is uploaded twice, it shouldn't upload a double of the names and designation, 