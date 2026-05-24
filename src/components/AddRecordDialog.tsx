import { useState } from "react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./ui/dialog";
import { createRecord } from "@/services/api";
import { Plus } from "lucide-react";

interface AddRecordDialogProps {
  onSuccess: () => void;
}

export default function AddRecordDialog({ onSuccess }: AddRecordDialogProps) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    employee_name: "",
    designation: "",
    date: new Date().toISOString().split("T")[0],
    check_in_time: "",
    check_out_time: "",
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (
      !formData.employee_name ||
      !formData.designation ||
      !formData.check_in_time
    ) {
      alert("Please fill in all required fields");
      return;
    }

    setLoading(true);
    try {
      const checkInDateTime = `${formData.date} ${formData.check_in_time}:00`;
      const checkOutDateTime = formData.check_out_time
        ? `${formData.date} ${formData.check_out_time}:00`
        : undefined;

      await createRecord({
        employee_name: formData.employee_name,
        designation: formData.designation,
        date: formData.date,
        check_in_time: checkInDateTime,
        check_out_time: checkOutDateTime,
      });

      // Reset form
      setFormData({
        employee_name: "",
        designation: "",
        date: new Date().toISOString().split("T")[0],
        check_in_time: "",
        check_out_time: "",
      });

      setOpen(false);
      onSuccess();
    } catch (error) {
      console.error("Create failed:", error);
      alert("Failed to create record");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="rounded-2xl h-11 px-5">
          <Plus className="mr-2 h-4 w-4" />
          Add New Record
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Add New Attendance Record</DialogTitle>
          <DialogDescription>
            Manually create an attendance record for an employee
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit}>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Employee Name *</label>
              <Input
                placeholder="Enter employee name"
                value={formData.employee_name}
                onChange={(e) =>
                  setFormData({ ...formData, employee_name: e.target.value })
                }
                required
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Designation *</label>
              <Input
                placeholder="e.g., Software Developer"
                value={formData.designation}
                onChange={(e) =>
                  setFormData({ ...formData, designation: e.target.value })
                }
                required
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Date *</label>
              <Input
                type="date"
                value={formData.date}
                onChange={(e) =>
                  setFormData({ ...formData, date: e.target.value })
                }
                required
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Check-In Time *</label>
              <Input
                type="time"
                value={formData.check_in_time}
                onChange={(e) =>
                  setFormData({ ...formData, check_in_time: e.target.value })
                }
                required
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">
                Check-Out Time (Optional)
              </label>
              <Input
                type="time"
                value={formData.check_out_time}
                onChange={(e) =>
                  setFormData({ ...formData, check_out_time: e.target.value })
                }
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? "Creating..." : "Create Record"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
