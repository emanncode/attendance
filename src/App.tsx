import { BrowserRouter, Routes, Route } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<div>Dashboard</div>} />
      </Routes>

      {/* Global toast notifications */}
      <Toaster richColors position="bottom-right" />
    </BrowserRouter>
  );
}

export default App;
