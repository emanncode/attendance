import { useState } from "react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "./ui/card";
import { checkOut, type CheckOutData } from "@/services/api";
import { MapPin, LogOut, Loader2 } from "lucide-react";

export default function CheckOutForm() {
  const [name, setName] = useState("");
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
  const handleCheckOut = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);

    if (!name.trim()) {
      setMessage({ type: "error", text: "Please enter your name" });
      return;
    }

    if (!location) {
      setMessage({ type: "error", text: "Please capture your location first" });
      return;
    }

    setLoading(true);

    try {
      const data: CheckOutData = {
        name: name.trim(),
        latitude: location.latitude,
        longitude: location.longitude,
      };

      const response = await checkOut(data);

      if (response.success) {
        setMessage({ type: "success", text: response.message });

        if (response.data?.duration) {
          setMessage({
            type: "success",
            text: `${response.message} Duration: ${response.data.duration}`,
          });
        }

        setName("");
        setLocation(null);
      } else {
        setMessage({ type: "error", text: response.message });
      }
    } catch (error: any) {
      setMessage({
        type: "error",
        text:
          error.response?.data?.message ||
          "Failed to check out. Please try again.",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="w-full max-w-2xl mx-auto">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <LogOut className="h-5 w-5 text-danger" />
          Check Out
        </CardTitle>
        <CardDescription>
          Record your departure time and location
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleCheckOut} className="space-y-6">
          <div className="space-y-2">
            <label htmlFor="name" className="text-sm font-medium text-text">
              Full Name *
            </label>
            <Input
              id="name"
              type="text"
              placeholder="Enter your full name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={loading}
              required
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium text-text">Location *</label>
            <Button
              type="button"
              variant="outline"
              onClick={getLocation}
              disabled={gettingLocation || loading}
              className="w-full"
            >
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
            className="w-full bg-danger hover:bg-danger-dark"
            size="lg"
          >
            {loading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Checking out...
              </>
            ) : (
              "Check Out"
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
