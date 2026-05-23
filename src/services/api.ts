import axios from "axios";

const API_BASE_URL = 'http://attendance.local';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
});

// Types
export interface CheckInData {
  name: string;
  designation: string;
  latitude: number;
  longitude: number;
}

export interface CheckOutData {
  name: string;
  latitude: number;
  longitude: number;
}

export interface AttendanceRecord {
  id: string;
  employee_name: string;
  designation: string;
  check_in_time: string;
  check_out_time: string | null;
  check_in_lat: string;
  check_in_lng: string;
  check_out_lat: string | null;
  check_out_lng: string | null;
  date: string;
  created_at: string;
  updated_at: string;
}

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data?: T;
  count?: number;
}

export interface AdminCredentials {
  username: string;
  password: string;
}

export interface AdminData {
  username: string;
  token: string;
}

// Employee Endpoints
export const checkIn = async (data: CheckInData): Promise<ApiResponse<Record<string, never>>> => {
  const response = await api.post("/check-in.php", data);
  return response.data;
};

export const checkOut = async (
  data: CheckOutData,
): Promise<ApiResponse<{ duration?: string }>> => {
  const response = await api.post("/check-out.php", data);
  return response.data;
};

export const getRecords = async (
  params: { name?: string; date?: string } = {},
): Promise<ApiResponse<AttendanceRecord[]>> => {
  const response = await api.get("/get-records.php", { params });
  return response.data;
};

// Admin Endpoints
export const adminLogin = async (
  credentials: AdminCredentials,
): Promise<ApiResponse<AdminData>> => {
  const response = await api.post("/admin/login.php", credentials);
  return response.data;
};

export const getAllRecords = async (
  params: {
    start_date?: string;
    end_date?: string;
    employee_name?: string;
  } = {},
): Promise<ApiResponse<AttendanceRecord[]>> => {
  const response = await api.get("/admin/get-all-records.php", { params });
  return response.data;
};

export const exportRecords = (
  params: {
    start_date?: string;
    end_date?: string;
  } = {},
): void => {
  const queryString = new URLSearchParams(params as Record<string, string>).toString();
  window.open(`${API_BASE_URL}/admin/export.php?${queryString}`, "_blank");
};

export default api;
