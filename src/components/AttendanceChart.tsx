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
    const data: { date: string; present: number; late: number; early: number }[] = [];

    if (timeRange === "day") {
      // Last 24 hours by hour
      for (let i = 23; i >= 0; i--) {
        const hour = new Date(now);
        hour.setHours(now.getHours() - i, 0, 0, 0);
        const hourStr = hour.getHours().toString().padStart(2, "0") + ":00";
        
        const hourRecords = records.filter((r) => {
          const checkIn = new Date(r.check_in_time);
          return checkIn.getHours() === hour.getHours() &&
                 checkIn.toDateString() === now.toDateString();
        });

        data.push({
          date: hourStr,
          present: hourRecords.length,
          late: hourRecords.filter(r => new Date(r.check_in_time).getHours() > 8).length,
          early: hourRecords.filter(r => r.check_out_time && new Date(r.check_out_time).getHours() < 17).length,
        });
      }
    } else if (timeRange === "week") {
      // Last 7 days
      for (let i = 6; i >= 0; i--) {
        const day = new Date(now);
        day.setDate(now.getDate() - i);
        const dateStr = day.toLocaleDateString("en-US", { weekday: "short" });
        
        const dayRecords = records.filter(
          (r) => r.date === day.toISOString().split("T")[0]
        );

        data.push({
          date: dateStr,
          present: dayRecords.length,
          late: dayRecords.filter(r => new Date(r.check_in_time).getHours() > 8).length,
          early: dayRecords.filter(r => r.check_out_time && new Date(r.check_out_time).getHours() < 17).length,
        });
      }
    } else if (timeRange === "month") {
      // Last 30 days grouped by week
      for (let i = 3; i >= 0; i--) {
        const weekStart = new Date(now);
        weekStart.setDate(now.getDate() - (i * 7 + 6));
        const weekEnd = new Date(now);
        weekEnd.setDate(now.getDate() - (i * 7));
        
        const weekRecords = records.filter((r) => {
          const recordDate = new Date(r.date);
          return recordDate >= weekStart && recordDate <= weekEnd;
        });

        data.push({
          date: `Week ${4 - i}`,
          present: weekRecords.length,
          late: weekRecords.filter(r => new Date(r.check_in_time).getHours() > 8).length,
          early: weekRecords.filter(r => r.check_out_time && new Date(r.check_out_time).getHours() < 17).length,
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
          late: monthRecords.filter(r => new Date(r.check_in_time).getHours() > 8).length,
          early: monthRecords.filter(r => r.check_out_time && new Date(r.check_out_time).getHours() < 17).length,
        });
      }
    }

    return data;
  }, [records, timeRange]);

  return (
    <div className="bg-white/80 backdrop-blur-2xl rounded-[28px] border border-white/60 shadow-[0_10px_30px_rgba(15,23,42,0.05)] p-7">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h3 className="text-xl font-bold text-slate-900 mb-1">
            Attendance Overview
          </h3>
          <p className="text-sm text-text-muted">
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
              className="capitalize"
            >
              {range}
            </Button>
          ))}
        </div>
      </div>

      <ResponsiveContainer width="100%" height={300}>
        <BarChart data={chartData}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis 
            dataKey="date" 
            stroke="#64748b" 
            fontSize={12}
            tickLine={false}
          />
          <YAxis 
            stroke="#64748b" 
            fontSize={12}
            tickLine={false}
          />
          <Tooltip 
            contentStyle={{
              backgroundColor: "rgba(255, 255, 255, 0.95)",
              border: "1px solid #e2e8f0",
              borderRadius: "12px",
              padding: "12px",
            }}
          />
          <Legend 
            wrapperStyle={{ paddingTop: "20px" }}
            iconType="circle"
          />
          <Bar 
            dataKey="present" 
            fill="#10b981" 
            name="Present" 
            radius={[8, 8, 0, 0]}
          />
          <Bar 
            dataKey="late" 
            fill="#f59e0b" 
            name="Late" 
            radius={[8, 8, 0, 0]}
          />
          <Bar 
            dataKey="early" 
            fill="#a855f7" 
            name="Early Departure" 
            radius={[8, 8, 0, 0]}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}