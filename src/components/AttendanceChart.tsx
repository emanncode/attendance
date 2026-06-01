import { useState, useMemo } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import { Button } from "./ui/button";
import type { AttendanceRecord } from "@/services/api";

type TimeRange = "day" | "week" | "month" | "year";

interface AttendanceChartProps {
  records: AttendanceRecord[];
}

export default function AttendanceChart({ records }: AttendanceChartProps) {
  const [timeRange, setTimeRange] = useState<TimeRange>("week");

  const chartData = useMemo(() => {
    const now = new Date();

    const getLagosDateStr = (date: Date) => {
      return new Intl.DateTimeFormat("en-CA", {
        timeZone: "Africa/Lagos",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(date);
    };

    const currentLagosDate = getLagosDateStr(now);

    const data: {
      date: string;
      present: number;
      late: number;
      early: number;
    }[] = [];

    // Helper to parse server date (local) to local date object
    const parseDate = (dateStr: string | null) => {
      if (!dateStr) return null;
      const isoStr = dateStr.includes(" ")
        ? dateStr.replace(" ", "T")
        : dateStr;
      return new Date(isoStr);
    };

    const isLate = (d: Date) => {
      const hours = d.getHours();
      const minutes = d.getMinutes();
      return hours > 10 || (hours === 10 && minutes > 30);
    };

    const isEarly = (d: string) => {
      const timePart = d.includes(" ") ? d.split(" ")[1] : d;
      return timePart < "17:00:00";
    };

    if (timeRange === "day") {
      // Last 24 hours by hour
      for (let i = 23; i >= 0; i--) {
        const hour = new Date(now);
        hour.setHours(now.getHours() - i, 0, 0, 0);
        const hourStr = hour.getHours().toString().padStart(2, "0") + ":00";

        const hourRecords = records.filter((r) => {
          const checkIn = parseDate(r.check_in_time);
          if (!checkIn) return false;
          return (
            checkIn.getHours() === hour.getHours() &&
            r.date === currentLagosDate
          );
        });

        data.push({
          date: hourStr,
          present: hourRecords.length,
          late: hourRecords.filter((r) => {
            const d = parseDate(r.check_in_time);
            return d ? isLate(d) : false;
          }).length,
          early: hourRecords.filter((r) => {
            return r.check_out_time ? isEarly(r.check_out_time) : false;
          }).length,
        });
      }
    } else if (timeRange === "week") {
      // Last 7 days
      for (let i = 6; i >= 0; i--) {
        const day = new Date(now);
        day.setDate(now.getDate() - i);
        const dateStr = day.toLocaleDateString("en-US", { weekday: "short" });
        const lagosDate = getLagosDateStr(day);

        const dayRecords = records.filter((r) => r.date === lagosDate);

        data.push({
          date: dateStr,
          present: dayRecords.length,
          late: dayRecords.filter((r) => {
            const d = parseDate(r.check_in_time);
            return d ? isLate(d) : false;
          }).length,
          early: dayRecords.filter((r) => {
            return r.check_out_time ? isEarly(r.check_out_time) : false;
          }).length,
        });
      }
    } else if (timeRange === "month") {
      // Last 30 days grouped by week
      for (let i = 3; i >= 0; i--) {
        const weekStart = new Date(now);
        weekStart.setDate(now.getDate() - (i * 7 + 6));
        const weekEnd = new Date(now);
        weekEnd.setDate(now.getDate() - i * 7);

        const weekRecords = records.filter((r) => {
          const recordDate = new Date(r.date);
          return recordDate >= weekStart && recordDate <= weekEnd;
        });

        data.push({
          date: `Week ${4 - i}`,
          present: weekRecords.length,
          late: weekRecords.filter((r) => {
            const d = parseDate(r.check_in_time);
            return d ? isLate(d) : false;
          }).length,
          early: weekRecords.filter((r) => {
            return r.check_out_time ? isEarly(r.check_out_time) : false;
          }).length,
        });
      }
    } else if (timeRange === "year") {
      // Last 12 months
      for (let i = 11; i >= 0; i--) {
        const month = new Date(now);
        month.setMonth(now.getMonth() - i);
        const monthStr = month.toLocaleDateString("en-US", { month: "short" });

        const monthRecords = records.filter((r) => {
          const recordDate = new Date(r.date);
          return (
            recordDate.getMonth() === month.getMonth() &&
            recordDate.getFullYear() === month.getFullYear()
          );
        });

        data.push({
          date: monthStr,
          present: monthRecords.length,
          late: monthRecords.filter((r) => {
            const d = parseDate(r.check_in_time);
            return d ? isLate(d) : false;
          }).length,
          early: monthRecords.filter((r) => {
            return r.check_out_time ? isEarly(r.check_out_time) : false;
          }).length,
        });
      }
    }

    return data;
  }, [records, timeRange]);

  return (
    <div className="relative overflow-hidden bg-white/75 backdrop-blur-2xl rounded-4xl border border-white/60 shadow-[0_20px_60px_rgba(15,23,42,0.08)] p-8">
      <div
        className="absolute -top-30 -right-25 w-70 h-70 rounded-full blur-3xl pointer-events-none"
        style={{
          background: "rgba(255,107,0,0.08)",
        }}
      />
      <div
        className="absolute -bottom-30 -left-25 w-70 h-70 rounded-full blur-3xl pointer-events-none"
        style={{
          background: "rgba(255,107,0,0.08)",
        }}
      />
      <div className="flex flex-col lg:flex-row lg:items-start justify-between mb-6">
        <div>
          <h3 className="text-2xl font-bold tracking-tight text-slate-900 mb-2">
            Attendance Overview
          </h3>
          <p className="text-sm leading-relaxed text-slate-500">
            Track attendance patterns over time
          </p>
        </div>
        <div className="flex gap-2">
          {(["day", "week", "month", "year"] as TimeRange[]).map((range) => (
            <Button
              key={range}
              variant={timeRange === range ? "default" : "outline"}
              size="sm"
              onClick={() => setTimeRange(range)}
              className={`capitalize px-4 transition-all duration-300  ${
                timeRange === range
                  ? "shadow-lg scale-[1.02]"
                  : "hover:bg-white hover:shadow-sm"
              }`}
            >
              {range}
            </Button>
          ))}
        </div>
      </div>

      <ResponsiveContainer width="100%" height={320}>
        <BarChart data={chartData}>
          <defs>
            <linearGradient id="presentGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10b981" stopOpacity={1} />
              <stop offset="100%" stopColor="#059669" stopOpacity={0.9} />
            </linearGradient>

            <linearGradient id="lateGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f59e0b" stopOpacity={1} />
              <stop offset="100%" stopColor="#d97706" stopOpacity={0.9} />
            </linearGradient>

            <linearGradient id="earlyGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#a855f7" stopOpacity={1} />
              <stop offset="100%" stopColor="#7e22ce" stopOpacity={0.9} />
            </linearGradient>
          </defs>

          <CartesianGrid
            strokeDasharray="4 6"
            stroke="rgba(148,163,184,0.18)"
          />

          <XAxis
            dataKey="date"
            stroke="#64748b"
            fontSize={12}
            tickLine={false}
          />

          <YAxis stroke="#64748b" fontSize={12} tickLine={false} />

          <Tooltip
            cursor={{
              fill: "rgba(255,107,0,0.04)",
              radius: 12,
            }}
            contentStyle={{
              backgroundColor: "rgba(255, 255, 255, 0.95)",
              border: "1px solid #e2e8f0",
              borderRadius: "18px",
              padding: "12px",
            }}
          />

          <Legend
            wrapperStyle={{
              paddingTop: "30px",
              fontSize: "13px",
            }}
            iconType="plainline"
          />

          <Bar
            animationDuration={1200}
            dataKey="present"
            fill="url(#presentGradient)"
            name="Present"
            radius={[8, 8, 0, 0]}
          />

          <Bar
            animationDuration={1200}
            dataKey="late"
            fill="url(#lateGradient)"
            name="Late"
            radius={[8, 8, 0, 0]}
          />

          <Bar
            animationDuration={1200}
            dataKey="early"
            fill="url(#earlyGradient)"
            name="Early Departure"
            radius={[8, 8, 0, 0]}
          />
        </BarChart>
      </ResponsiveContainer>

      {/* Analytics Summary Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-8">
        <div className="rounded-2xl bg-emerald-50 border border-emerald-100 p-4">
          <div className="text-xs font-medium text-emerald-700 mb-1">
            Present
          </div>

          <div className="text-2xl font-bold text-emerald-900">
            {chartData.reduce((a, b) => a + b.present, 0)}
          </div>
        </div>

        <div className="rounded-2xl bg-amber-50 border border-amber-100 p-4">
          <div className="text-xs font-medium text-amber-700 mb-1">
            Late Arrivals
          </div>

          <div className="text-2xl font-bold text-amber-900">
            {chartData.reduce((a, b) => a + b.late, 0)}
          </div>
        </div>

        <div className="rounded-2xl bg-violet-50 border border-violet-100 p-4">
          <div className="text-xs font-medium text-violet-700 mb-1">
            Early Departure
          </div>

          <div className="text-2xl font-bold text-violet-900">
            {chartData.reduce((a, b) => a + b.early, 0)}
          </div>
        </div>
      </div>
    </div>
  );
}
