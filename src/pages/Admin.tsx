import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  getAllRecords,
  exportRecords,
  type AttendanceRecord,
} from "@/services/api";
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
import { Badge } from "@/components/ui/badge";
import { Download, LogOut, Search, Calendar } from "lucide-react";
import { format } from "date-fns";

export default function Admin() {
  const navigate = useNavigate();
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchName, setSearchName] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const adminUsername = localStorage.getItem("admin_username");

  // Check if admin is logged in
  useEffect(() => {
    const token = localStorage.getItem("admin_token");
    if (!token) {
      navigate("/admin/login");
    } else {
      fetchRecords();
    }
  }, []);

  const fetchRecords = async () => {
    setLoading(true);
    try {
      const params: any = {};
      if (startDate) params.start_date = startDate;
      if (endDate) params.end_date = endDate;
      if (searchName) params.employee_name = searchName;

      const response = await getAllRecords(params);
      if (response.success && response.data) {
        setRecords(response.data);
      }
    } catch (error) {
      console.error("Failed to fetch records:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("admin_token");
    localStorage.removeItem("admin_username");
    navigate("/admin/login");
  };

  const handleExport = () => {
    const params: any = {};
    if (startDate) params.start_date = startDate;
    if (endDate) params.end_date = endDate;
    exportRecords(params);
  };

  const getStatusBadge = (record: AttendanceRecord) => {
    if (record.check_out_time) {
      return (
        <Badge className="bg-slate-100 text-slate-700 border-0 rounded-full px-3 py-1">
          Completed
        </Badge>
      );
    }

    return (
      <Badge className="bg-emerald-100 text-emerald-700 border-0 rounded-full px-3 py-1">
        Checked In
      </Badge>
    );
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
          style={{
            background: "rgba(255,107,0,0.08)",
          }}
        />

        <div
          className="absolute bottom-[-15%] left-[-10%] w-112.5 h-112.5 rounded-full blur-3xl"
          style={{
            background: "rgba(59,130,246,0.06)",
          }}
        />
      </div>
      <header className="sticky top-0 z-50 backdrop-blur-2xl border-b border-white/40 bg-white/70">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center gap-3 mb-1">
                <div className="w-10 h-10 rounded-2xl bg-linear-to-br from-primary to-[#ff8c3a] flex items-center justify-center shadow-lg">
                  <Calendar className="h-5 w-5 text-white" />
                </div>

                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                    Attendance Dashboard
                  </h1>

                  <p className="text-sm text-slate-500">
                    Welcome back, {adminUsername}
                  </p>
                </div>
              </div>
            </div>

            <Button
              variant="outline"
              onClick={handleLogout}
              className="rounded-2xl h-11 px-5 bg-white/70 backdrop-blur-xl border-white/60 hover:bg-white"
            >
              <LogOut className="mr-2 h-4 w-4" />
              Logout
            </Button>
          </div>
        </div>
      </header>

      <div className="container mx-auto px-4 py-8">
        <div className="mb-7">
          <div className="rounded-4xl overflow-hidden relative p-8 border border-white/40 shadow-[0_20px_60px_rgba(15,23,42,0.08)]">
            <div
              className="absolute inset-0"
              style={{
                background:
                  "linear-gradient(135deg, #0d2150 0%, #0a1628 60%, #14203a 100%)",
              }}
            />

            <div
              className="absolute inset-0"
              style={{
                background:
                  "radial-gradient(circle at top right, rgba(255,107,0,0.18), transparent 30%)",
              }}
            />

            <div className="relative z-10">
              <div className="text-white/60 text-sm mb-2">
                Attendance Management System
              </div>

              <h2 className="text-4xl font-bold text-white tracking-tight mb-3">
                Monitor employee attendance effortlessly.
              </h2>

              <p className="text-white/70 max-w-2xl leading-relaxed">
                Search, filter, export, and manage attendance records from one
                centralized dashboard.
              </p>
            </div>
          </div>
        </div>
        {/* Filters */}
        <div className="bg-white/75 backdrop-blur-2xl rounded-[28px] border border-white/60 shadow-[0_10px_40px_rgba(15,23,42,0.06)] p-7 mb-7">
          <h2 className="text-xl font-bold tracking-tight text-slate-900 mb-5">
            Filters
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-medium text-text">
                Employee Name
              </label>
              <div className="relative">
                <Search className="absolute left-3 top-3.5 h-4 w-4 text-text-muted" />
                <Input
                  placeholder="Search by name..."
                  value={searchName}
                  onChange={(e) => setSearchName(e.target.value)}
                  className="pl-9"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-text">
                Start Date
              </label>
              <Input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-text">End Date</label>
              <Input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-text invisible">
                Actions
              </label>
              <Button onClick={fetchRecords} className="w-full">
                <Search className="mr-2 h-4 w-4" />
                Search
              </Button>
            </div>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          <div className="bg-white/80 backdrop-blur-2xl rounded-[28px] border border-white/60 shadow-[0_10px_30px_rgba(15,23,42,0.05)] p-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_20px_40px_rgba(15,23,42,0.08)]">
            <div className="text-sm text-text-muted mb-1">Total Records</div>
            <div className="text-4xl tracking-tight font-bold text-text">
              {records.length}
            </div>
          </div>
          <div className="bg-white/80 backdrop-blur-2xl rounded-[28px] border border-white/60 shadow-[0_10px_30px_rgba(15,23,42,0.05)] p-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_20px_40px_rgba(15,23,42,0.08)]">
            <div className="text-sm text-text-muted mb-1">Checked In</div>
            <div className="text-4xl tracking-tight font-bold text-success">
              {records.filter((r) => !r.check_out_time).length}
            </div>
          </div>
          <div className="bg-white/80 backdrop-blur-2xl rounded-[28px] border border-white/60 shadow-[0_10px_30px_rgba(15,23,42,0.05)] p-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_20px_40px_rgba(15,23,42,0.08)]">
            <div className="text-sm text-text-muted mb-1">Completed</div>
            <div className="text-4xl tracking-tight font-bold text-text">
              {records.filter((r) => r.check_out_time).length}
            </div>
          </div>
        </div>

        {/* Export Button */}
        <div className="flex justify-end mb-4">
          <Button
            onClick={handleExport}
            className="rounded-2xl h-11 px-5 bg-white/80 border border-white/60 text-slate-900 hover:bg-white shadow-md"
          >
            <Download className="mr-2 h-4 w-4" />
            Export to CSV
          </Button>
        </div>

        {/* Records Table */}
        <div className="overflow-hidden rounded-4xl border border-white/60 bg-white/80 backdrop-blur-2xl shadow-[0_10px_40px_rgba(15,23,42,0.06)]">
          <Table>
            <TableHeader className="bg-slate-50/80">
              <TableRow>
                <TableHead className="h-14 text-xs uppercase tracking-wider text-slate-500 font-semibold">
                  Employee
                </TableHead>
                <TableHead className="h-14 text-xs uppercase tracking-wider text-slate-500 font-semibold">
                  Designation
                </TableHead>
                <TableHead className="h-14 text-xs uppercase tracking-wider text-slate-500 font-semibold">
                  Date
                </TableHead>
                <TableHead className="h-14 text-xs uppercase tracking-wider text-slate-500 font-semibold">
                  Check In
                </TableHead>
                <TableHead className="h-14 text-xs uppercase tracking-wider text-slate-500 font-semibold">
                  Check Out
                </TableHead>
                <TableHead className="h-14 text-xs uppercase tracking-wider text-slate-500 font-semibold">
                  Status
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8">
                    <div className="flex items-center justify-center gap-3 text-slate-500">
                      <div className="w-5 h-5 border-2 border-slate-300 border-t-slate-700 rounded-full animate-spin" />
                      Loading attendance records...
                    </div>
                  </TableCell>
                </TableRow>
              ) : records.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={6}
                    className="text-center py-8 text-text-muted"
                  >
                    No records found
                  </TableCell>
                </TableRow>
              ) : (
                records.map((record) => (
                  <TableRow
                    key={record.id}
                    className="hover:bg-slate-50/70 transition-colors"
                  >
                    <TableCell className="font-medium">
                      {record.employee_name}
                    </TableCell>
                    <TableCell>{record.designation}</TableCell>
                    <TableCell>{record.date}</TableCell>
                    <TableCell>
                      {record.check_in_time
                        ? format(new Date(record.check_in_time), "HH:mm:ss")
                        : "-"}
                    </TableCell>
                    <TableCell>
                      {record.check_out_time
                        ? format(new Date(record.check_out_time), "HH:mm:ss")
                        : "-"}
                    </TableCell>
                    <TableCell>{getStatusBadge(record)}</TableCell>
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
