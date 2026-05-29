import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  getEmployees,
  addEmployee,
  deleteEmployee,
  importEmployees,
} from "@/services/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import AdminLayout from "@/components/AdminLayout";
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
import { Plus, Trash2, Upload } from "lucide-react";

export default function Employees() {
  const navigate = useNavigate();
  const [employees, setEmployees] = useState<
    Array<{ employee_name: string; designation: string; email?: string }>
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
    <AdminLayout currentPage="employees">
      <div className="max-w-7xl mx-auto">
        {/* Header with Add Button */}
        <div className="mb-10">
          <h1 className="text-4xl font-bold text-slate-900 mb-2">Employees</h1>
          <p className="text-slate-600">
            Manage employee records and designations
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex gap-3 mb-8 flex-wrap">
          <Dialog open={addDialogOpen} onOpenChange={setAddDialogOpen}>
            <DialogTrigger asChild>
              <Button className="gap-2 bg-orange-500 hover:bg-orange-600 text-white">
                <Plus className="w-4 h-4" />
                Add Employee
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Add New Employee</DialogTitle>
                <DialogDescription>
                  Enter employee details to add them to the system.
                </DialogDescription>
              </DialogHeader>

              <form onSubmit={handleAddEmployee} className="space-y-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium text-slate-900">
                    Employee Name *
                  </label>
                  <Input
                    placeholder="John Doe"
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
                  <label className="text-sm font-medium text-slate-900">
                    Designation *
                  </label>
                  <Input
                    placeholder="Software Engineer"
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
                  <label className="text-sm font-medium text-slate-900">
                    Email
                  </label>
                  <Input
                    placeholder="john@example.com"
                    type="email"
                    value={formData.email}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        email: e.target.value,
                      })
                    }
                  />
                </div>

                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setAddDialogOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" className="bg-orange-500 hover:bg-orange-600">
                    Add Employee
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>

          <label htmlFor="csv-upload">
            <Button
              type="button"
              variant="outline"
              className="gap-2"
              disabled={importing}
              onClick={() => document.getElementById("csv-upload")?.click()}
            >
              <Upload className="w-4 h-4" />
              {importing ? "Importing..." : "Import CSV"}
            </Button>
          </label>
          <input
            id="csv-upload"
            type="file"
            accept=".csv"
            style={{ display: "none" }}
            onChange={handleCSVImport}
            disabled={importing}
          />
        </div>

        {/* Employees Table */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <Table>
            <TableHeader>
              <TableRow className="border-slate-200 bg-slate-50">
                <TableHead className="text-slate-900 font-semibold">
                  Name
                </TableHead>
                <TableHead className="text-slate-900 font-semibold">
                  Designation
                </TableHead>
                <TableHead className="text-slate-900 font-semibold">
                  Email
                </TableHead>
                <TableHead className="text-right text-slate-900 font-semibold">
                  Actions
                </TableHead>
              </TableRow>
            </TableHeader>

            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-center py-12">
                    <div className="flex flex-col items-center justify-center space-y-3">
                      <div className="w-8 h-8 border-4 border-orange-500 border-t-transparent rounded-full animate-spin" />
                      <p className="text-slate-600 font-medium">
                        Loading employees...
                      </p>
                    </div>
                  </TableCell>
                </TableRow>
              ) : employees.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-center py-12">
                    <p className="text-slate-600">No employees found</p>
                  </TableCell>
                </TableRow>
              ) : (
                employees.map((emp) => (
                  <TableRow
                    key={emp.employee_name}
                    className="border-slate-200 hover:bg-slate-50 transition-colors"
                  >
                    <TableCell className="text-slate-900 font-medium">
                      {emp.employee_name}
                    </TableCell>
                    <TableCell className="text-slate-600">
                      {emp.designation}
                    </TableCell>
                    <TableCell className="text-slate-600">
                      {emp.email || "-"}
                    </TableCell>
                    <TableCell className="text-right">
                      <Dialog
                        open={
                          deleteDialogOpen &&
                          selectedEmployee === emp.employee_name
                        }
                        onOpenChange={(open) => {
                          if (!open) {
                            setDeleteDialogOpen(false);
                            setSelectedEmployee("");
                          }
                        }}
                      >
                        <DialogTrigger asChild>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-red-600 hover:bg-red-50"
                            onClick={() => {
                              setSelectedEmployee(emp.employee_name);
                              setDeleteDialogOpen(true);
                            }}
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </DialogTrigger>
                        <DialogContent>
                          <DialogHeader>
                            <DialogTitle>Delete Employee</DialogTitle>
                            <DialogDescription>
                              Are you sure you want to delete {emp.employee_name}?
                              This action cannot be undone.
                            </DialogDescription>
                          </DialogHeader>

                          <DialogFooter>
                            <Button
                              type="button"
                              variant="outline"
                              onClick={() => {
                                setDeleteDialogOpen(false);
                                setSelectedEmployee("");
                              }}
                            >
                              Cancel
                            </Button>
                            <Button
                              type="button"
                              variant="destructive"
                              onClick={handleDeleteEmployee}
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
    </AdminLayout>
  );
        {/* Header with Add Button */}
}
