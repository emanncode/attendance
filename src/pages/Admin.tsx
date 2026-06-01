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
import AdminLayout from "@/components/AdminLayout";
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
import { Download, Search } from "lucide-react";
import { format } from "date-fns";

export default function Admin() {
  const navigate = useNavigate();
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchName, setSearchName] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [activeFilter, setActiveFilter] = useState<
    "today" | "week" | "month" | "year" | null
  >(null);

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

  const handleExport = () => {
    const params: Record<string, string> = {};
    if (startDate) params.start_date = startDate;
    if (endDate) params.end_date = endDate;
    exportRecords(params);
  };

  const calculateStats = () => {
    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Lagos",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    const todayRecords = records.filter((r) => r.date === today);

    const onTimeThreshold = "10:30:00";
    const earlyDepartureThreshold = "17:00:00";

    const onTime = todayRecords.filter((r) => {
      if (!r.check_in_time) return false;
      const timePart = r.check_in_time.includes(" ")
        ? r.check_in_time.split(" ")[1]
        : r.check_in_time;
      return timePart <= onTimeThreshold;
    }).length;

    const lateArrivals = todayRecords.filter((r) => {
      if (!r.check_in_time) return false;
      const timePart = r.check_in_time.includes(" ")
        ? r.check_in_time.split(" ")[1]
        : r.check_in_time;
      return timePart > onTimeThreshold;
    }).length;

    const earlyDepartures = todayRecords.filter((r) => {
      if (!r.check_out_time) return false;
      const timePart = r.check_out_time.includes(" ")
        ? r.check_out_time.split(" ")[1]
        : r.check_out_time;
      return timePart < earlyDepartureThreshold;
    }).length;

    const checkedIn = records.filter((r) => !r.check_out_time).length;
    const completed = records.filter((r) => r.check_out_time).length;

    const uniqueToday = new Set(todayRecords.map((r) => r.employee_name)).size;
    const absent = Math.max(0, employees.length - uniqueToday);

    return {
      total: records.length,
      onTime,
      lateArrivals,
      earlyDepartures,
      checkedIn,
      completed,
      absent,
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

    setActiveFilter(filter);
    setStartDate(startDate);
    setEndDate(endDate);
    fetchRecords();
  };

  return (
    <AdminLayout currentPage="dashboard">
      <div className="lg:px-[8%]">
        {/* Page Header */}
        <div className="mb-10">
          <h1 className="text-4xl font-bold text-slate-900 mb-2">
            Attendance Dashboard
          </h1>
          <p className="text-slate-600">
            Search, filter, export, and manage attendance records from one
            centralized dashboard.
          </p>
        </div>

        {/* Filters */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 mb-8">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between mb-6">
            <h2 className="text-lg font-bold text-slate-900">Filters</h2>

            {/* Quick Filter Buttons */}
            <div className="flex gap-2 flex-wrap">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setQuickFilter("today")}
                className={
                  activeFilter === "today"
                    ? "bg-orange-500 text-white border-orange-500 hover:bg-orange-600"
                    : ""
                }
              >
                Today
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setQuickFilter("week")}
                className={
                  activeFilter === "week"
                    ? "bg-orange-500 text-white border-orange-500 hover:bg-orange-600"
                    : ""
                }
              >
                This Week
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setQuickFilter("month")}
                className={
                  activeFilter === "month"
                    ? "bg-orange-500 text-white border-orange-500 hover:bg-orange-600"
                    : ""
                }
              >
                This Month
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setQuickFilter("year")}
                className={
                  activeFilter === "year"
                    ? "bg-orange-500 text-white border-orange-500 hover:bg-orange-600"
                    : ""
                }
              >
                This Year
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-900">
                Employee Name
              </label>
              <div className="relative">
                <Search className="absolute left-3 top-3.5 h-4 w-4 text-slate-500" />
                <Input
                  placeholder="Search by name..."
                  value={searchName}
                  onChange={(e) => setSearchName(e.target.value)}
                  className="pl-9"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-900">
                Start Date
              </label>
              <Input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-900">
                End Date
              </label>
              <Input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 hover:shadow-md transition-shadow">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-lg bg-blue-100 flex items-center justify-center">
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
            <div className="text-sm text-slate-600 mb-1">Total Records</div>
            <div className="text-3xl font-bold text-slate-900">
              {stats.total}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 hover:shadow-md transition-shadow">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-lg bg-emerald-100 flex items-center justify-center">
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
            <div className="text-sm text-slate-600 mb-1">On Time</div>
            <div className="text-3xl font-bold text-emerald-600">
              {stats.onTime}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 hover:shadow-md transition-shadow">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-lg bg-orange-100 flex items-center justify-center">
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
            <div className="text-sm text-slate-600 mb-1">Late Arrivals</div>
            <div className="text-3xl font-bold text-orange-600">
              {stats.lateArrivals}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 hover:shadow-md transition-shadow">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-lg bg-red-100 flex items-center justify-center">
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
            <div className="text-sm text-slate-600 mb-1">Absent Today</div>
            <div className="text-3xl font-bold text-red-600">
              {stats.absent}
            </div>
          </div>
        </div>

        {/* Chart */}
        <AttendanceChart records={records} />

        {/* Export & Add Buttons */}
        <div className="flex justify-between items-center my-8 gap-4">
          <AddRecordDialog onSuccess={fetchRecords} />

          <Button
            onClick={handleExport}
            className="gap-2 bg-orange-500 hover:bg-orange-600 text-white h-11 px-5"
          >
            <Download className="w-4 h-4" />
            Export to CSV
          </Button>
        </div>

        {/* Records Table */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <Table>
            <TableHeader>
              <TableRow className="border-slate-200 bg-slate-50">
                <TableHead className="text-slate-900 font-semibold">
                  Employee
                </TableHead>
                <TableHead className="text-slate-900 font-semibold">
                  Designation
                </TableHead>
                <TableHead className="text-slate-900 font-semibold">
                  Date
                </TableHead>
                <TableHead className="text-slate-900 font-semibold">
                  Check In
                </TableHead>
                <TableHead className="text-slate-900 font-semibold">
                  Check Out
                </TableHead>
                <TableHead className="text-slate-900 font-semibold">
                  Work Hours
                </TableHead>
                <TableHead className="text-slate-900 font-semibold text-right">
                  Status
                </TableHead>
                <TableHead className="text-slate-900 font-semibold text-right">
                  Actions
                </TableHead>
              </TableRow>
            </TableHeader>

            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-20">
                    <div className="flex flex-col items-center justify-center space-y-3">
                      <div className="w-8 h-8 border-4 border-orange-500 border-t-transparent rounded-full animate-spin" />
                      <p className="text-slate-600 font-medium">
                        Loading records...
                      </p>
                    </div>
                  </TableCell>
                </TableRow>
              ) : records.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-20">
                    <div className="flex flex-col items-center justify-center space-y-2">
                      <div className="w-12 h-12 rounded-lg bg-slate-100 flex items-center justify-center mb-2">
                        <Search className="h-6 w-6 text-slate-400" />
                      </div>
                      <p className="text-slate-900 font-semibold text-lg">
                        No records found
                      </p>
                      <p className="text-slate-600 text-sm">
                        Try adjusting your filters
                      </p>
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                records.map((record) => (
                  <TableRow
                    key={record.id}
                    className="border-slate-200 hover:bg-slate-50 transition-colors"
                  >
                    <TableCell className="text-slate-900 font-medium">
                      {record.employee_name}
                    </TableCell>
                    <TableCell className="text-slate-600">
                      {record.designation}
                    </TableCell>
                    <TableCell className="text-slate-600">
                      {formatDateStr(record.date)}
                    </TableCell>
                    <TableCell className="text-slate-600">
                      {formatTime(record.check_in_time)}
                    </TableCell>
                    <TableCell className="text-slate-600">
                      {formatTime(record.check_out_time)}
                    </TableCell>
                    <TableCell className="text-slate-600">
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
    </AdminLayout>
  );
}
