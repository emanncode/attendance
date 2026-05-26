import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  getAllRecords,
  exportRecords,
  getEmployees,
  type AttendanceRecord,
} from "@/services/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import AttendanceChart from "@/components/AttendanceChart";
import RecordActions from "@/components/RecordActions";
import AddRecordDialog from "@/components/AddRecordDialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Download, LogOut, Search } from "lucide-react";
import { format } from "date-fns";
// import { useCallback, useMemo } from "react";

export default function Admin() {
  const navigate = useNavigate();
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchName, setSearchName] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const adminUsername = localStorage.getItem("admin_username");

  const fetchRecords = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, string> = {};
      if (startDate) params.start_date = startDate;
      if (endDate) params.end_date = endDate;
      if (searchName) params.employee_name = searchName;

      const response = await getAllRecords(params);
      if (response.success && response.data) {
        setRecords(response.data);
      }
    } catch (error) {
      console.error("Failed to fetch records:", error);
      // If unauthorized, redirect to login
      if ((error as any).response?.status === 401) {
        localStorage.removeItem("admin_username");
        navigate("/admin/login");
      }
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, searchName, navigate]);

  const fetchEmployeesList = useCallback(async () => {
    try {
      const response = await getEmployees();
      if (response.success && response.data) {
        setEmployees(response.data);
      }
    } catch (error) {
      console.error("Failed to fetch employees:", error);
    }
  }, []);

  useEffect(() => {
    const adminUser = localStorage.getItem("admin_username");
    if (!adminUser) {
      navigate("/admin/login");
    } else {
      fetchRecords();
      fetchEmployeesList();
    }
  }, [navigate, fetchRecords, fetchEmployeesList]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchRecords();
    }, 500);

    return () => clearTimeout(timer);
  }, [searchName, startDate, endDate, fetchRecords]);

  useEffect(() => {
    let lastActivity = Date.now();
    const TIMEOUT = 30 * 60 * 1000; // 30 minutes

    const resetTimer = () => {
      lastActivity = Date.now();
    };

    const checkInactivity = setInterval(() => {
      if (Date.now() - lastActivity > TIMEOUT) {
        localStorage.removeItem("admin_username");
        navigate("/admin/login");
      }
    }, 60000); // Check every minute

    // Reset on user activity
    window.addEventListener("mousemove", resetTimer);
    window.addEventListener("keypress", resetTimer);
    window.addEventListener("click", resetTimer);

    return () => {
      clearInterval(checkInactivity);
      window.removeEventListener("mousemove", resetTimer);
      window.removeEventListener("keypress", resetTimer);
      window.removeEventListener("click", resetTimer);
    };
  }, [navigate]);

  useEffect(() => {
    const interval = setInterval(() => {
      fetchRecords();
    }, 10000);

    return () => clearInterval(interval);
  }, [fetchRecords]);

  const handleLogout = () => {
    localStorage.removeItem("admin_username");
    navigate("/admin/login");
  };

  const handleExport = () => {
    const params: Record<string, string> = {};
    if (startDate) params.start_date = startDate;
    if (endDate) params.end_date = endDate;
    exportRecords(params);
  };

  const calculateStats = () => {
    const today = new Date().toISOString().split("T")[0];
    const todayRecords = records.filter((r) => r.date === today);

    const workStartHour = 9;
    const workEndHour = 17;

    const onTime = todayRecords.filter((r) => {
      if (!r.check_in_time) return false;
      const isoStr = r.check_in_time.includes(" ") ? r.check_in_time.replace(" ", "T") : r.check_in_time;
      const checkInHour = new Date(isoStr).getHours();
      return checkInHour <= workStartHour;
    }).length;

    const lateArrivals = todayRecords.filter((r) => {
      if (!r.check_in_time) return false;
      const isoStr = r.check_in_time.includes(" ") ? r.check_in_time.replace(" ", "T") : r.check_in_time;
      const checkInHour = new Date(isoStr).getHours();
      return checkInHour > workStartHour;
    }).length;

    const earlyDepartures = todayRecords.filter((r) => {
      if (!r.check_out_time) return false;
      const isoStr = r.check_out_time.includes(" ") ? r.check_out_time.replace(" ", "T") : r.check_out_time;
      const checkOutHour = new Date(isoStr).getHours();
      return checkOutHour < workEndHour;
    }).length;

    const checkedIn = records.filter((r) => !r.check_out_time).length;
    const completed = records.filter((r) => r.check_out_time).length;

    const uniqueToday = new Set(todayRecords.map(r => r.employee_name)).size;
    const absent = Math.max(0, employees.length - uniqueToday);

    return {
      total: records.length,
      onTime,
      lateArrivals,
      earlyDepartures,
      checkedIn,
      completed,
      absent
    };
  };

  const stats = calculateStats();

  const formatTime = (timeStr: string | null) => {
    if (!timeStr) return "-";
    // Check if it's already a full ISO string or just a time
    const isoStr = timeStr.includes(" ") ? timeStr.replace(" ", "T") : timeStr;
    const date = isoStr.includes("T")
      ? new Date(isoStr)
      : new Date(`2000-01-01T${isoStr}`);

    if (isNaN(date.getTime())) return timeStr;
    return format(date, "hh:mm a");
  };

  const calculateWorkHours = (
    checkIn: string | null,
    checkOut: string | null,
  ) => {
    if (!checkIn || !checkOut) return "-";

    try {
      const start = new Date(checkIn.replace(" ", "T"));
      const end = new Date(checkOut.replace(" ", "T"));

      if (isNaN(start.getTime()) || isNaN(end.getTime())) return "-";

      const diffMs = end.getTime() - start.getTime();
      const hours = Math.floor(diffMs / (1000 * 60 * 60));
      const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));

      return `${hours}h ${minutes}m`;
    } catch {
      return "-";
    }
  };

  const formatDateStr = (dateStr: string) => {
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return dateStr;
    return format(date, "MMM dd, yyyy");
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

  const setQuickFilter = (filter: "today" | "week" | "month" | "year") => {
    const today = new Date();
    const endDate = today.toISOString().split("T")[0];
    let startDate = "";

    if (filter === "today") {
      startDate = endDate;
    } else if (filter === "week") {
      const weekAgo = new Date(today);
      weekAgo.setDate(today.getDate() - 7);
      startDate = weekAgo.toISOString().split("T")[0];
    } else if (filter === "month") {
      const monthAgo = new Date(today);
      monthAgo.setMonth(today.getMonth() - 1);
      startDate = monthAgo.toISOString().split("T")[0];
    } else if (filter === "year") {
      const yearAgo = new Date(today);
      yearAgo.setFullYear(today.getFullYear() - 1);
      startDate = yearAgo.toISOString().split("T")[0];
    }

    setStartDate(startDate);
    setEndDate(endDate);
    fetchRecords();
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
            <div className="flex items-center gap-3 mb-1">
              <h1 className="text-5xl font-bold tracking-tight text-slate-900">
                ROUVOO<span className="text-primary">.</span>
              </h1>
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                  Attendance Dashboard
                </h1>
                <p className="text-sm text-slate-500">
                  Welcome back, {adminUsername}
                </p>
              </div>
            </div>

            {/* Add this button next to Logout */}
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                onClick={() => navigate("/admin/employees")}
                className="rounded-2xl h-11 px-5"
              >
                Manage Employees
              </Button>
              <Button variant="outline" onClick={handleLogout}>
                <LogOut className="mr-2 h-4 w-4" />
                Logout
              </Button>
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-400 mx-auto px-4 py-8">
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
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-xl font-bold tracking-tight text-slate-900">
              Filters
            </h2>

            {/* Quick Filter Buttons */}
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setQuickFilter("today")}
              >
                Today
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setQuickFilter("week")}
              >
                This Week
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setQuickFilter("month")}
              >
                This Month
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setQuickFilter("year")}
              >
                This Year
              </Button>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-7 gap-4 mb-6">
          {/* Total Records */}
          <div className="bg-white/80 backdrop-blur-2xl rounded-[28px] border border-white/60 shadow-[0_10px_30px_rgba(15,23,42,0.05)] p-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_20px_40px_rgba(15,23,42,0.08)]">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-xl bg-blue-100 flex items-center justify-center">
                <svg
                  className="w-5 h-5 text-blue-600"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"
                  />
                </svg>
              </div>
            </div>
            <div className="text-sm text-text-muted mb-1">Total Records</div>
            <div className="text-3xl tracking-tight font-bold text-text">
              {stats.total}
            </div>
          </div>

          {/* On Time */}
          <div className="bg-white/80 backdrop-blur-2xl rounded-[28px] border border-white/60 shadow-[0_10px_30px_rgba(15,23,42,0.05)] p-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_20px_40px_rgba(15,23,42,0.08)]">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-100 flex items-center justify-center">
                <svg
                  className="w-5 h-5 text-emerald-600"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                  />
                </svg>
              </div>
            </div>
            <div className="text-sm text-text-muted mb-1">On Time</div>
            <div className="text-3xl tracking-tight font-bold text-emerald-600">
              {stats.onTime}
            </div>
          </div>

          {/* Late Arrivals */}
          <div className="bg-white/80 backdrop-blur-2xl rounded-[28px] border border-white/60 shadow-[0_10px_30px_rgba(15,23,42,0.05)] p-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_20px_40px_rgba(15,23,42,0.08)]">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-xl bg-orange-100 flex items-center justify-center">
                <svg
                  className="w-5 h-5 text-orange-600"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                  />
                </svg>
              </div>
            </div>
            <div className="text-sm text-text-muted mb-1">Late Arrivals</div>
            <div className="text-3xl tracking-tight font-bold text-orange-600">
              {stats.lateArrivals}
            </div>
          </div>

          {/* Early Departures */}
          <div className="bg-white/80 backdrop-blur-2xl rounded-[28px] border border-white/60 shadow-[0_10px_30px_rgba(15,23,42,0.05)] p-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_20px_40px_rgba(15,23,42,0.08)]">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-xl bg-purple-100 flex items-center justify-center">
                <svg
                  className="w-5 h-5 text-purple-600"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
                  />
                </svg>
              </div>
            </div>
            <div className="text-sm text-text-muted mb-1">Early Departures</div>
            <div className="text-3xl tracking-tight font-bold text-purple-600">
              {stats.earlyDepartures}
            </div>
          </div>

          {/* Checked In */}
          <div className="bg-white/80 backdrop-blur-2xl rounded-[28px] border border-white/60 shadow-[0_10px_30px_rgba(15,23,42,0.05)] p-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_20px_40px_rgba(15,23,42,0.08)]">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-xl bg-green-100 flex items-center justify-center">
                <svg
                  className="w-5 h-5 text-green-600"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M11 16l-4-4m0 0l4-4m-4 4h14m-5 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h7a3 3 0 013 3v1"
                  />
                </svg>
              </div>
            </div>
            <div className="text-sm text-text-muted mb-1">Checked In</div>
            <div className="text-3xl tracking-tight font-bold text-green-600">
              {stats.checkedIn}
            </div>
          </div>

          {/* Completed */}
          <div className="bg-white/80 backdrop-blur-2xl rounded-[28px] border border-white/60 shadow-[0_10px_30px_rgba(15,23,42,0.05)] p-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_20px_40px_rgba(15,23,42,0.08)]">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center">
                <svg
                  className="w-5 h-5 text-slate-600"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M5 13l4 4L19 7"
                  />
                </svg>
              </div>
            </div>
            <div className="text-sm text-text-muted mb-1">Completed</div>
            <div className="text-3xl tracking-tight font-bold text-slate-600">
              {stats.completed}
            </div>
          </div>

          {/* Absent */}
          <div className="bg-white/80 backdrop-blur-2xl rounded-[28px] border border-white/60 shadow-[0_10px_30px_rgba(15,23,42,0.05)] p-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_20px_40px_rgba(15,23,42,0.08)]">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-xl bg-red-100 flex items-center justify-center">
                <svg
                  className="w-5 h-5 text-red-600"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </div>
            </div>
            <div className="text-sm text-text-muted mb-1">Absent Today</div>
            <div className="text-3xl tracking-tight font-bold text-red-600">
              {stats.absent}
            </div>
          </div>
        </div>

        {/* Chart */}
        <AttendanceChart records={records} />

        {/* Export & Add Buttons */}
        <div className="flex justify-between items-center my-4">
          <AddRecordDialog onSuccess={fetchRecords} />

          <Button
            onClick={handleExport}
            variant="outline"
            className="rounded-2xl h-11 px-5"
          >
            <Download className="mr-2 h-4 w-4" />
            Export to CSV
          </Button>
        </div>

        {/* Records Table */}
        <div className="overflow-hidden rounded-4xl border border-white/60 bg-white/80 backdrop-blur-2xl shadow-[0_10px_40px_rgba(15,23,42,0.06)]">
          <Table>
            <TableHeader>
              <TableRow className="border-white/40">
                <TableHead className="text-slate-900">Employee</TableHead>
                <TableHead className="text-slate-900">Designation</TableHead>
                <TableHead className="text-slate-900">Date</TableHead>
                <TableHead className="text-slate-900">Check In</TableHead>
                <TableHead className="text-slate-900">Check Out</TableHead>
                <TableHead className="text-slate-900">Work Hours</TableHead>
                <TableHead className="text-slate-900 text-right">
                  Status
                </TableHead>
                <TableHead className="text-slate-900 text-right">
                  Actions
                </TableHead>
              </TableRow>
            </TableHeader>

            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-20">
                    <div className="flex flex-col items-center justify-center space-y-3">
                      <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
                      <p className="text-slate-500 font-medium">
                        Loading records...
                      </p>
                    </div>
                  </TableCell>
                </TableRow>
              ) : records.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-20">
                    <div className="flex flex-col items-center justify-center space-y-2">
                      <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center mb-2">
                        <Search className="h-6 w-6 text-slate-400" />
                      </div>
                      <p className="text-slate-900 font-semibold text-lg">
                        No records found
                      </p>
                      <p className="text-slate-500">
                        Try adjusting your filters or search terms
                      </p>
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                records.map((record) => (
                  <TableRow
                    key={record.id}
                    className="group hover:bg-slate-50/50 transition-colors border-white/40"
                  >
                    <TableCell className="py-4">
                      <div className="font-semibold text-slate-900">
                        {record.employee_name}
                      </div>
                    </TableCell>
                    <TableCell className="text-slate-500">
                      {record.designation}
                    </TableCell>
                    <TableCell className="text-slate-600">
                      {formatDateStr(record.date)}
                    </TableCell>
                    <TableCell className="text-emerald-600 font-medium">
                      {formatTime(record.check_in_time)}
                    </TableCell>
                    <TableCell className="text-orange-600 font-medium">
                      {formatTime(record.check_out_time)}
                    </TableCell>
                    <TableCell className="text-slate-900 font-semibold">
                      {calculateWorkHours(
                        record.check_in_time,
                        record.check_out_time,
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      {getStatusBadge(record)}
                    </TableCell>
                    <TableCell className="text-right">
                      <RecordActions record={record} onUpdate={fetchRecords} />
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
