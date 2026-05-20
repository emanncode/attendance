import { useState } from "react";
import CheckInForm from "@/components/CheckInForm";
import CheckOutForm from "@/components/CheckOutForm";
import { Button } from "@/components/ui/button";

export default function Home() {
  const [activeTab, setActiveTab] = useState<"check-in" | "check-out">(
    "check-in",
  );

  return (
    <div className="min-h-screen bg-surface">
      <div className="container mx-auto px-4 py-8 max-w-4xl">
        <header className="text-center mb-12 slide-up">
          <h1 className="text-4xl font-bold text-text mb-2">
            Employee Attendance
          </h1>
          <p className="text-text-muted">
            Track your daily check-in and check-out
          </p>
        </header>
        <div className="flex gap-4 mb-8 justify-center">
          <Button
            variant={activeTab === "check-in" ? "default" : "outline"}
            onClick={() => setActiveTab("check-in")}
            className={
              activeTab === "check-in" ? "bg-success hover:bg-success-dark" : ""
            }
          >
            Check In
          </Button>
          <Button
            variant={activeTab === "check-out" ? "default" : "outline"}
            onClick={() => setActiveTab("check-out")}
            className={
              activeTab === "check-out" ? "bg-danger hover:bg-danger-dark" : ""
            }
          >
            Check Out
          </Button>
        </div>
        <div className="fade-in">
          {activeTab === "check-in" ? <CheckInForm /> : <CheckOutForm />}
        </div>
      </div>
    </div>
  );
}
