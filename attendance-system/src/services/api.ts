import axios from "axios";

const configuredBaseUrl = import.meta.env.VITE_API_BASE_URL as
  | string
  | undefined;

export const API_BASE_URL = (
  configuredBaseUrl?.trim() || "http://localhost:8000"
).replace(/\/+$/, "");

export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data?: T;
  count?: number;
}

export interface EmployeeSearchResult {
  id: number;
  employee_name: string;
  designation: string;
}

export interface AdminEmployee {
  id: number;
  employee_name: string;
  designation: string;
  email: string | null;
  has_pin: boolean;
  is_active: number;
  created_at: string;
}

export interface AdminSession {
  username: string;
  csrf_token: string;
  expires_at: string;
}

export interface AdminCredentials {
  username: string;
  password: string;
}

export interface AttendanceActionPayload {
  employee_id: number;
  pin: string;
  latitude: number;
  longitude: number;
  accuracy_m: number;
  captured_at: string;
}

export interface CheckInResult {
  id: string | number;
  employee_id: number;
  employee_name: string;
  check_in_time: string;
  email_sent: boolean;
}

export interface CheckOutResult {
  id: string | number;
  employee_id: number;
  employee_name: string;
  check_out_time: string;
  duration: string;
  email_sent: boolean;
}

export interface AttendanceRecord {
  id: string | number;
  employee_id: number | null;
  employee_name: string;
  designation: string;
  check_in_time: string;
  check_out_time: string | null;
  date: string;
  check_in_lat: string | null;
  check_in_lng: string | null;
  check_in_accuracy_m: string | null;
  check_in_captured_at: string | null;
  check_out_lat: string | null;
  check_out_lng: string | null;
  check_out_accuracy_m: string | null;
  check_out_captured_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface RecordsQuery {
  start_date?: string;
  end_date?: string;
  employee_name?: string;
  employee_id?: number | string;
}

export interface ExportQuery {
  start_date?: string;
  end_date?: string;
  include_location?: 1;
}

export interface CreateRecordPayload {
  employee_id: number;
  date: string;
  check_in_time: string;
  check_out_time?: string;
  check_in_lat?: number;
  check_in_lng?: number;
  check_in_accuracy_m?: number;
  check_in_captured_at?: string;
  check_out_lat?: number;
  check_out_lng?: number;
  check_out_accuracy_m?: number;
  check_out_captured_at?: string;
}

export interface UpdateRecordPayload {
  check_in_time?: string;
  check_out_time?: string | null;
}

export interface AttendanceAuditEntry {
  id: number;
  attendance_id: number;
  operation: "created" | "updated" | "deleted";
  changed_at: string;
  reason: string | null;
  before_values: {
    employee_id: number | null;
    date: string;
    check_in_time: string;
    check_out_time: string | null;
  } | null;
  after_values: {
    employee_id: number | null;
    date: string;
    check_in_time: string;
    check_out_time: string | null;
  } | null;
  admin_id: number;
  admin_username: string;
}

export interface AddEmployeePayload {
  employee_name: string;
  designation: string;
  email?: string;
  pin: string;
}

export interface ImportEmployeeRow {
  employee_name: string;
  designation: string;
  email?: string;
  pin?: string;
}

export interface ImportEmployeesResult {
  imported: number;
  skipped: number;
  errors: string[];
}

/** Kept in memory only. Never persisted to localStorage or sessionStorage. */
let csrfToken: string | null = null;
let adminUnauthorizedHandler: (() => void) | null = null;

export function setCsrfToken(token: string | null): void {
  csrfToken = token;
}

export function getCsrfToken(): string | null {
  return csrfToken;
}

export function setAdminUnauthorizedHandler(handler: (() => void) | null): void {
  adminUnauthorizedHandler = handler;
}

/**
 * Clears the in-memory CSRF token and notifies the auth provider that the
 * admin session is no longer valid. The API interceptor calls this for 401
 * responses from authenticated admin endpoints.
 */
export function notifyAdminUnauthorized(): void {
  csrfToken = null;
  adminUnauthorizedHandler?.();
}

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

function isAdminEndpoint(url: string | undefined): boolean {
  return typeof url === "string" && url.startsWith("/admin/");
}

function isAdminLoginEndpoint(url: string | undefined): boolean {
  return typeof url === "string" && url.startsWith("/admin/login.php");
}

function isAdminSessionEndpoint(url: string | undefined): boolean {
  return typeof url === "string" && url.startsWith("/admin/session.php");
}

api.interceptors.request.use((config) => {
  const method = (config.method ?? "get").toUpperCase();
  const url = config.url;
  const stateChanging =
    method === "POST" ||
    method === "PUT" ||
    method === "PATCH" ||
    method === "DELETE";

  if (
    stateChanging &&
    isAdminEndpoint(url) &&
    !isAdminLoginEndpoint(url) &&
    csrfToken
  ) {
    config.headers.set("X-CSRF-Token", csrfToken);
  }

  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (axios.isAxiosError(error)) {
      const url = error.config?.url;
      if (
        error.response?.status === 401 &&
        isAdminEndpoint(url) &&
        !isAdminLoginEndpoint(url) &&
        !isAdminSessionEndpoint(url)
      ) {
        notifyAdminUnauthorized();
      }
    }
    return Promise.reject(error);
  },
);

interface ApiErrorBody {
  message?: unknown;
}

export function getApiErrorStatus(error: unknown): number | undefined {
  if (axios.isAxiosError(error)) {
    return error.response?.status;
  }
  return undefined;
}

export function getApiErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    const data: unknown = error.response?.data;
    if (data && typeof data === "object" && "message" in data) {
      const message = (data as ApiErrorBody).message;
      if (typeof message === "string" && message.trim()) {
        return message.trim();
      }
    }
    if (error.code === "ERR_NETWORK") {
      return "Unable to reach the server. Check your connection and try again.";
    }
    if (error.response?.status === 401) {
      return "Your session has expired. Please log in again.";
    }
    if (error.response?.status === undefined && error.message) {
      return error.message;
    }
    return fallback;
  }
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  return fallback;
}

export const searchEmployees = async (
  query: string,
): Promise<ApiResponse<EmployeeSearchResult[]>> => {
  const response = await api.get<ApiResponse<EmployeeSearchResult[]>>(
    "/get-employees.php",
    { params: { q: query } },
  );
  return response.data;
};

export const checkIn = async (
  data: AttendanceActionPayload,
): Promise<ApiResponse<CheckInResult>> => {
  const response = await api.post<ApiResponse<CheckInResult>>(
    "/check-in.php",
    data,
  );
  return response.data;
};

export const checkOut = async (
  data: AttendanceActionPayload,
): Promise<ApiResponse<CheckOutResult>> => {
  const response = await api.post<ApiResponse<CheckOutResult>>(
    "/check-out.php",
    data,
  );
  return response.data;
};

export const adminLogin = async (
  credentials: AdminCredentials,
): Promise<ApiResponse<AdminSession>> => {
  const response = await api.post<ApiResponse<AdminSession>>(
    "/admin/login.php",
    credentials,
  );
  return response.data;
};

export const getAdminSession = async (): Promise<ApiResponse<AdminSession>> => {
  const response =
    await api.get<ApiResponse<AdminSession>>("/admin/session.php");
  return response.data;
};

export const adminLogout = async (): Promise<ApiResponse<null>> => {
  const response = await api.post<ApiResponse<null>>("/admin/logout.php");
  return response.data;
};

export const getAllRecords = async (
  params: RecordsQuery = {},
): Promise<ApiResponse<AttendanceRecord[]>> => {
  const response = await api.get<ApiResponse<AttendanceRecord[]>>(
    "/admin/get-all-records.php",
    { params },
  );
  return response.data;
};

export const createRecord = async (
  data: CreateRecordPayload,
): Promise<ApiResponse<AttendanceRecord>> => {
  const response = await api.post<ApiResponse<AttendanceRecord>>(
    "/admin/create-record.php",
    data,
  );
  return response.data;
};

export const updateRecord = async (
  id: string | number,
  data: UpdateRecordPayload,
): Promise<ApiResponse<AttendanceRecord>> => {
  const response = await api.put<ApiResponse<AttendanceRecord>>(
    "/admin/update-record.php",
    { id, ...data },
  );
  return response.data;
};

export const deleteRecord = async (
  id: string | number,
): Promise<ApiResponse<null>> => {
  const response = await api.delete<ApiResponse<null>>(
    "/admin/delete-record.php",
    { data: { id } },
  );
  return response.data;
};

function parseFilename(header: unknown): string | null {
  if (typeof header !== "string") return null;
  const match = /filename="?([^";]+)"?/i.exec(header);
  return match ? match[1] : null;
}

async function readBlobErrorMessage(error: unknown): Promise<string | null> {
  if (!axios.isAxiosError(error)) return null;
  const data: unknown = error.response?.data;
  if (
    data &&
    typeof data === "object" &&
    typeof (data as Blob).text === "function"
  ) {
    try {
      const text = await (data as Blob).text();
      const parsed: unknown = JSON.parse(text);
      if (parsed && typeof parsed === "object" && "message" in parsed) {
        const message = (parsed as ApiErrorBody).message;
        if (typeof message === "string" && message.trim()) {
          return message.trim();
        }
      }
    } catch {
      return null;
    }
  }
  return null;
}

export const exportRecords = async (params: ExportQuery = {}): Promise<void> => {
  try {
    const response = await api.get<Blob>("/admin/export.php", {
      params,
      responseType: "blob",
    });

    const contentType = String(response.headers?.["content-type"] ?? "");
    if (contentType.includes("application/json")) {
      let message = "Export failed. Please try again.";
      try {
        const text = await response.data.text();
        const parsed: unknown = JSON.parse(text);
        if (parsed && typeof parsed === "object" && "message" in parsed) {
          const apiMessage = (parsed as ApiErrorBody).message;
          if (typeof apiMessage === "string" && apiMessage.trim()) {
            message = apiMessage.trim();
          }
        }
      } catch {
        // Keep the default message when the response is not valid JSON.
      }
      throw new Error(message);
    }

    const filename =
      parseFilename(response.headers?.["content-disposition"]) ??
      `attendance-export-${new Date().toISOString().slice(0, 10)}.csv`;
    const url = window.URL.createObjectURL(response.data);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  } catch (error) {
    const blobMessage = await readBlobErrorMessage(error);
    if (blobMessage) {
      throw new Error(blobMessage, { cause: error });
    }
    throw error;
  }
};

export const getAdminEmployees = async (): Promise<
  ApiResponse<AdminEmployee[]>
> => {
  const response =
    await api.get<ApiResponse<AdminEmployee[]>>("/admin/get-employees.php");
  return response.data;
};

export const getAttendanceAuditHistory = async (
  attendanceId: number | string,
): Promise<ApiResponse<AttendanceAuditEntry[]>> => {
  const response = await api.get<ApiResponse<AttendanceAuditEntry[]>>(
    "/admin/attendance-audit.php",
    { params: { id: attendanceId } },
  );
  return response.data;
};

export const addEmployee = async (
  data: AddEmployeePayload,
): Promise<ApiResponse<AdminEmployee>> => {
  const response = await api.post<ApiResponse<AdminEmployee>>(
    "/admin/add-employee.php",
    data,
  );
  return response.data;
};

export const deleteEmployee = async (
  employeeId: number,
): Promise<ApiResponse<null>> => {
  const response = await api.delete<ApiResponse<null>>(
    "/admin/delete-employee.php",
    { data: { employee_id: employeeId } },
  );
  return response.data;
};

export const setEmployeePin = async (data: {
  employee_id: number;
  pin: string;
}): Promise<ApiResponse<null>> => {
  const response = await api.post<ApiResponse<null>>(
    "/admin/set-employee-pin.php",
    data,
  );
  return response.data;
};

export const importEmployees = async (
  employees: ImportEmployeeRow[],
): Promise<ApiResponse<ImportEmployeesResult>> => {
  const response = await api.post<ApiResponse<ImportEmployeesResult>>(
    "/admin/import-employees.php",
    { employees },
  );
  return response.data;
};

export default api;
