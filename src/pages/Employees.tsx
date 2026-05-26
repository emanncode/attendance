import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { getEmployees, addEmployee, deleteEmployee, importEmployees } from "@/services/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Plus, Trash2, ArrowLeft, Upload } from "lucide-react";

export default function Employees() {
  const navigate = useNavigate();
  const [employees, setEmployees] = useState<
    Array<{ employee_name: string; designation: string }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState("");
  const [formData, setFormData] = useState({
    employee_name: "",
    designation: "",
    email: "",
  });

  useEffect(() => {
    const adminUser = localStorage.getItem("admin_username");
    if (!adminUser) {
      navigate("/admin/login");
    } else {
      fetchEmployees();
    }
  }, [navigate]);

  const fetchEmployees = async () => {
    setLoading(true);
    try {
      const response = await getEmployees();
      if (response.success && response.data) {
        setEmployees(response.data);
      }
    } catch (error) {
      console.error("Failed to fetch employees:", error);
      if ((error as any).response?.status === 401) {
        localStorage.removeItem("admin_username");
        navigate("/admin/login");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleAddEmployee = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.employee_name || !formData.designation) {
      alert("Please fill in all required fields");
      return;
    }

    try {
      await addEmployee(formData);
      setFormData({ employee_name: "", designation: "", email: "" });
      setAddDialogOpen(false);
      fetchEmployees();
    } catch (error) {
      console.error("Failed to add employee:", error);
      alert("Failed to add employee");
    }
  };

  const handleDeleteEmployee = async () => {
    try {
      await deleteEmployee(selectedEmployee);
      setDeleteDialogOpen(false);
      setSelectedEmployee("");
      fetchEmployees();
    } catch (error) {
      console.error("Failed to delete employee:", error);
      alert("Failed to delete employee");
    }
  };

  const handleCSVImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      const text = event.target?.result as string;
      const rows = text.split("\n").slice(1); // Skip header

      const employees = rows
        .filter((row) => row.trim())
        .map((row) => {
          const [name, designation, email] = row
            .split(",")
            .map((s) => s.trim());
          return { employee_name: name, designation, email };
        });

      setImporting(true);
      try {
        const response = await importEmployees(employees);
        alert(response.message);
        fetchEmployees();
      } catch (error) {
        alert("CSV import failed");
      } finally {
        setImporting(false);
        e.target.value = ""; // Reset input
      }
    };
    reader.readAsText(file);
  };

  return (
    <div
      className="min-h-screen relative overflow-hidden"
      style={{
        background:
          "linear-gradient(135deg, #f8fafc 0%, #f1f5f9 40%, #eef2ff 100%)",
      }}
    >
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div
          className="absolute top-[-10%] right-[-5%] w-125 h-125 rounded-full blur-3xl"
          style={{ background: "rgba(255,107,0,0.08)" }}
        />
        <div
          className="absolute bottom-[-15%] left-[-10%] w-112.5 h-112.5 rounded-full blur-3xl"
          style={{ background: "rgba(59,130,246,0.06)" }}
        />
      </div>

      <header className="sticky top-0 z-50 backdrop-blur-2xl border-b border-white/40 bg-white/70">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Button
                variant="ghost"
                onClick={() => navigate("/admin")}
                className="rounded-xl"
              >
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back to Dashboard
              </Button>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Employee Management
              </h1>
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-400 mx-auto px-6 py-8">
        {/* Header with Add Button */}
        <div className="flex justify-between items-center mb-6">
          <div>
            <h2 className="text-3xl font-bold text-slate-900">Employees</h2>
            <p className="text-slate-600">
              Manage employee records and designations
            </p>
          </div>
          <div className="flex gap-2">
            <label htmlFor="csv-upload">
              <Button
                type="button"
                variant="outline"
                className="rounded-2xl h-11 px-5"
                disabled={importing}
                onClick={() => document.getElementById("csv-upload")?.click()}
              >
                <Upload className="mr-2 h-4 w-4" />
                {importing ? "Importing..." : "Import CSV"}
              </Button>
            </label>
            <input
              id="csv-upload"
              type="file"
              accept=".csv"
              className="hidden"
              onChange={handleCSVImport}
            />

            <Dialog open={addDialogOpen} onOpenChange={setAddDialogOpen}>
              <DialogTrigger asChild>
                <Button className="rounded-2xl h-11 px-5">
                  <Plus className="mr-2 h-4 w-4" />
                  Add Employee
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Add New Employee</DialogTitle>
                  <DialogDescription>
                    Add a new employee to the system
                  </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleAddEmployee}>
                  <div className="space-y-4 py-4">
                    <div className="space-y-2">
                      <label className="text-sm font-medium">Full Name *</label>
                      <Input
                        placeholder="Enter employee name"
                        value={formData.employee_name}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            employee_name: e.target.value,
                          })
                        }
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-sm font-medium">
                        Designation *
                      </label>
                      <Input
                        placeholder="e.g., Software Developer"
                        value={formData.designation}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            designation: e.target.value,
                          })
                        }
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-sm font-medium">
                        Email (Optional)
                      </label>
                      <Input
                        type="email"
                        placeholder="employee@company.com"
                        value={formData.email}
                        onChange={(e) =>
                          setFormData({ ...formData, email: e.target.value })
                        }
                      />
                    </div>
                  </div>
                  <DialogFooter>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setAddDialogOpen(false)}
                    >
                      Cancel
                    </Button>
                    <Button type="submit">Add Employee</Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {/* Employees Table */}
        <div className="overflow-hidden rounded-[28px] border border-white/60 bg-white/80 backdrop-blur-2xl shadow-[0_10px_40px_rgba(15,23,42,0.06)]">
          <Table>
            <TableHeader>
              <TableRow className="border-white/40">
                <TableHead className="text-slate-900">Name</TableHead>
                <TableHead className="text-slate-900">Designation</TableHead>
                <TableHead className="text-slate-900 text-right">
                  Actions
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={3} className="text-center py-20">
                    <div className="flex flex-col items-center justify-center space-y-3">
                      <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
                      <p className="text-slate-500 font-medium">
                        Loading employees...
                      </p>
                    </div>
                  </TableCell>
                </TableRow>
              ) : employees.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={3} className="text-center py-20">
                    <p className="text-slate-900 font-semibold text-lg">
                      No employees found
                    </p>
                    <p className="text-slate-500">
                      Add your first employee to get started
                    </p>
                  </TableCell>
                </TableRow>
              ) : (
                employees.map((employee) => (
                  <TableRow
                    key={employee.employee_name}
                    className="group hover:bg-slate-50/50 transition-colors border-white/40"
                  >
                    <TableCell className="font-semibold text-slate-900">
                      {employee.employee_name}
                    </TableCell>
                    <TableCell className="text-slate-600">
                      {employee.designation}
                    </TableCell>
                    <TableCell className="text-right">
                      <Dialog
                        open={
                          deleteDialogOpen &&
                          selectedEmployee === employee.employee_name
                        }
                        onOpenChange={setDeleteDialogOpen}
                      >
                        <DialogTrigger asChild>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-danger hover:text-danger"
                            onClick={() =>
                              setSelectedEmployee(employee.employee_name)
                            }
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </DialogTrigger>
                        <DialogContent>
                          <DialogHeader>
                            <DialogTitle>Delete Employee</DialogTitle>
                            <DialogDescription>
                              Are you sure you want to delete{" "}
                              {employee.employee_name}? This action cannot be
                              undone.
                            </DialogDescription>
                          </DialogHeader>
                          <DialogFooter>
                            <Button
                              variant="outline"
                              onClick={() => setDeleteDialogOpen(false)}
                            >
                              Cancel
                            </Button>
                            <Button
                              variant="destructive"
                              onClick={handleDeleteEmployee}
                              className="bg-danger hover:bg-danger-dark"
                            >
                              Delete
                            </Button>
                          </DialogFooter>
                        </DialogContent>
                      </Dialog>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
}
