import axios from "axios";

const API_BASE_URL = "http://attendance.local";

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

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
}

export const checkIn = async (
  data: CheckInData,
): Promise<ApiResponse<Record<string, never>>> => {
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

export const exportRecords = async (
  params: {
    start_date?: string;
    end_date?: string;
  } = {},
): Promise<void> => {
  const queryString = new URLSearchParams(
    params as Record<string, string>,
  ).toString();
  
  try {
    const response = await fetch(`${API_BASE_URL}/admin/export.php?${queryString}`, {
      method: 'GET',
      credentials: 'include', // Ensure cookies are sent
    });

    if (!response.ok) throw new Error('Export failed');

    const blob = await response.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `attendance-export-${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
  } catch (error) {
    console.error('Export failed:', error);
    alert('Failed to export records. Please try again.');
  }
};

export const updateRecord = async (
  id: string,
  data: {
    check_in_time?: string;
    check_out_time?: string;
  },
): Promise<ApiResponse<any>> => {
  const response = await api.put("/admin/update-record.php", { id, ...data });
  return response.data;
};

export const deleteRecord = async (id: string): Promise<ApiResponse<any>> => {
  const response = await api.delete("/admin/delete-record.php", {
    data: { id },
  });
  return response.data;
};

export const createRecord = async (data: {
  employee_name: string;
  designation: string;
  date: string;
  check_in_time: string;
  check_out_time?: string;
  check_in_lat?: number;
  check_in_lng?: number;
}): Promise<ApiResponse<any>> => {
  const response = await api.post("/admin/create-record.php", data);
  return response.data;
};

export const getEmployees = async (): Promise<
  ApiResponse<Array<{ employee_name: string; designation: string }>>
> => {
  const response = await api.get("/get-employees.php");
  return response.data;
};

export const addEmployee = async (data: {
  employee_name: string;
  designation: string;
  email?: string;
}): Promise<ApiResponse<any>> => {
  const response = await api.post("/admin/add-employee.php", data);
  return response.data;
};

export const deleteEmployee = async (
  employee_name: string,
): Promise<ApiResponse<any>> => {
  const response = await api.delete("/admin/delete-employee.php", {
    data: { employee_name },
  });
  return response.data;
};

export const importEmployees = async (employees: Array<{
  employee_name: string;
  designation: string;
  email?: string;
}>): Promise<ApiResponse<any>> => {
  const response = await api.post('/admin/import-employees.php', { employees });
  return response.data;
};

export default api;
