import { useState, useEffect } from "react";
import axios from "axios";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "./ui/card";
import { checkIn, type CheckInData, getEmployees } from "@/services/api";
import { MapPin, Clock, Loader2 } from "lucide-react";

export default function CheckInForm() {
  const [name, setName] = useState("");
  const [designation, setDesignation] = useState("");
  const [loading, setLoading] = useState(false);
  const [location, setLocation] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [message, setMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [gettingLocation, setGettingLocation] = useState(false);
  const [employees, setEmployees] = useState<
    Array<{ employee_name: string; designation: string }>
  >([]);
  const [suggestions, setSuggestions] = useState<string[]>([]);

  // Get user's current locationCheckInData
  const getLocation = () => {
    setGettingLocation(true);
    setMessage(null);

    if (!navigator.geolocation) {
      setMessage({
        type: "error",
        text: "Geolocation is not supported by your browser",
      });
      setGettingLocation(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocation({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
        setMessage({
          type: "success",
          text: "Location captured successfully!",
        });
        setGettingLocation(false);
      },
      (error) => {
        setMessage({
          type: "error",
          text: `Unable to get location: ${error.message}`,
        });
        setGettingLocation(false);
      },
    );
  };

  useEffect(() => {
    const fetchEmployees = async () => {
      const response = await getEmployees();
      if (response.success && response.data) {
        setEmployees(response.data);
      }
    };
    fetchEmployees();
}, []);

  // Handle name change with suggestions
  const handleNameChange = (value: string) => {
    setName(value);

    if (value.length > 0) {
      const matches = employees
        .filter((emp) =>
          emp.employee_name.toLowerCase().includes(value.toLowerCase()),
        )
        .map((emp) => emp.employee_name)
        .slice(0, 5);
      setSuggestions(matches);
    } else {
      setSuggestions([]);
    }
  };

  // Validate name/designation match
  const validateEmployee = () => {
    const employee = employees.find((emp) => emp.employee_name === name);

    if (employee && employee.designation !== designation) {
      setMessage({
        type: "error",
        text: `Wrong designation! ${name} is a ${employee.designation}`,
      });
      return false;
    }
    return true;
  };

  // Handle check-in submission
 const handleCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);

    // Validation
    if (!name.trim() || !designation.trim()) {
      setMessage({ type: "error", text: "Please fill in all fields" });
      return;
    }

    if (!location) {
      setMessage({ type: "error", text: "Please capture your location first" });
      return;
    }

    if(!validateEmployee()) {
      return;
    }

    setLoading(true);

    try {
      const data: CheckInData = {
        name: name.trim(),
        designation: designation.trim(),
        latitude: location.latitude,
        longitude: location.longitude,
      };

      const response = await checkIn(data);

      if (response.success) {
        setMessage({ type: "success", text: response.message });
        // Clear form
        setName("");
        setDesignation("");
        setLocation(null);
      } else {
        setMessage({ type: "error", text: response.message });
      }
    } catch (error: unknown) {
      let errorMessage = "Failed to check in. Please try again.";
      if (axios.isAxiosError(error)) {
        errorMessage = error.response?.data?.message || errorMessage;
      }
      setMessage({
        type: "error",
        text: errorMessage,
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Clock className="h-5 w-5 text-success" />
          Check In
        </CardTitle>
        <CardDescription>Record your arrival time and location</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleCheckIn} className="space-y-6">
          <div className="space-y-2 relative">
            <label htmlFor="name" className="text-sm font-medium text-text">
              Full Name *
            </label>
            <Input
              id="name"
              type="text"
              placeholder="Enter your full name"
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              disabled={loading}
              required
            />
            {/* Autocomplete suggestions */}
            {suggestions.length > 0 && (
              <div className="absolute z-10 w-full mt-1 bg-white border border-border rounded-lg shadow-lg max-h-48 overflow-y-auto">
                {suggestions.map((suggestion, index) => (
                  <button
                    key={index}
                    type="button"
                    onClick={() => {
                      setName(suggestion);
                      const emp = employees.find(
                        (e) => e.employee_name === suggestion,
                      );
                      if (emp) setDesignation(emp.designation);
                      setSuggestions([]);
                    }}
                    className="w-full px-4 py-2 text-left hover:bg-slate-50 text-sm"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="space-y-2">
            <label
              htmlFor="designation"
              className="text-sm font-medium text-text"
            >
              Designation *
            </label>
            <Input
              id="designation"
              type="text"
              placeholder="e.g., Software Developer"
              value={designation}
              onChange={(e) => setDesignation(e.target.value)}
              disabled={loading}
              required
            />
          </div>
          <div className="space-y-2">
            {/* <label className="text-sm font-medium text-text">Location *</label> */}
            <Button type="button" variant="outline" onClick={getLocation}>
              {gettingLocation ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Getting location...
                </>
              ) : location ? (
                <>
                  <MapPin className="mr-2 h-4 w-4 text-success" />
                  Location captured
                </>
              ) : (
                <>
                  <MapPin className="mr-2 h-4 w-4" />
                  Capture Location
                </>
              )}
            </Button>
            {location && (
              <p className="text-xs text-text-muted mt-1">
                Lat: {location.latitude.toFixed(6)}, Lng:{" "}
                {location.longitude.toFixed(6)}
              </p>
            )}
          </div>
          {message && (
            <div
              className={`p-4 rounded-lg ${
                message.type === "success"
                  ? "bg-success/10 text-success-dark border border-success/20"
                  : "bg-danger/10 text-danger-dark border border-danger/20"
              }`}
            >
              {message.text}
            </div>
          )}
          <Button
            type="submit"
            disabled={loading || !location}
            variant="success"
            size="lg"
          >
            {loading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Checking in...
              </>
            ) : (
              "Check In"
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}