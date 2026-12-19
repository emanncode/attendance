import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import AdminLayout from "@/components/AdminLayout";
import AddEmployeeDialog from "@/components/AddEmployeeDialog";
import SetPinDialog from "@/components/SetPinDialog";
import { Badge } from "@/components/ui/badge";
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
} from "@/components/ui/dialog";
import {
  deleteEmployee,
  getAdminEmployees,
  getApiErrorMessage,
  getApiErrorStatus,
  importEmployees,
  notifyAdminUnauthorized,
  type AdminEmployee,
} from "@/services/api";
import { MAX_CSV_FILE_BYTES, parseEmployeeCsv } from "@/lib/csv";
import { Plus, Trash2, Upload } from "lucide-react";

interface ImportFeedback {
  type: "success" | "error" | "warning";
  summary: string;
  errors: string[];
}

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(typeof reader.result === "string" ? reader.result : "");
    };
    reader.onerror = () => {
      reject(new Error("Could not read the selected CSV file."));
    };
    reader.readAsText(file);
  });
}

export default function Employees() {
  const [employees, setEmployees] = useState<AdminEmployee[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [importing, setImporting] = useState(false);
  const [importFeedback, setImportFeedback] =
    useState<ImportFeedback | null>(null);

  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [pinTarget, setPinTarget] = useState<AdminEmployee | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminEmployee | null>(
    null,
  );
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const deletingRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const hasLoadedRef = useRef(false);
  const requestIdRef = useRef(0);

  const fetchEmployees = useCallback(async () => {
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    if (!hasLoadedRef.current) setLoading(true);
    setLoadError("");
    try {
      const response = await getAdminEmployees();
      if (requestId !== requestIdRef.current) return;
      if (response.success && response.data) {
        setEmployees(response.data);
        hasLoadedRef.current = true;
      } else {
        setLoadError(
          response.message || "Failed to load employees. Please try again.",
        );
      }
    } catch (error: unknown) {
      if (requestId !== requestIdRef.current) return;
      if (getApiErrorStatus(error) === 401) {
        notifyAdminUnauthorized();
        return;
      }
      setLoadError(
        getApiErrorMessage(error, "Failed to load employees. Please try again."),
      );
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    // This mount effect intentionally starts the authenticated initial fetch.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchEmployees();
  }, [fetchEmployees]);

  const refreshAfterChange = () => {
    void fetchEmployees();
  };

  const handleDeleteEmployee = async () => {
    if (!deleteTarget || deletingRef.current) return;
    deletingRef.current = true;
    setDeleting(true);
    setDeleteError("");
    try {
      const response = await deleteEmployee(deleteTarget.id);
      if (!response.success) {
        setDeleteError(
          response.message || "Failed to delete employee. Please try again.",
        );
        return;
      }
      const name = deleteTarget.employee_name;
      setDeleteTarget(null);
      setStatusMessage(`${name} was deactivated. Attendance history is retained.`);
      refreshAfterChange();
    } catch (error: unknown) {
      if (getApiErrorStatus(error) === 401) {
        notifyAdminUnauthorized();
        return;
      }
      setDeleteError(
        getApiErrorMessage(error, "Failed to delete employee. Please try again."),
      );
    } finally {
      deletingRef.current = false;
      setDeleting(false);
    }
  };

  const handleCSVImport = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setStatusMessage("");
    setImportFeedback(null);

    if (file.size > MAX_CSV_FILE_BYTES) {
      setImportFeedback({
        type: "error",
        summary: `CSV file is too large. Maximum size is ${Math.round(
          MAX_CSV_FILE_BYTES / 1024,
        )} KB.`,
        errors: [],
      });
      return;
    }

    setImporting(true);
    let parsedErrors: string[] = [];
    try {
      const text = await readFileAsText(file);
      const parsed = parseEmployeeCsv(text);
      parsedErrors = parsed.errors;
      if (parsed.employees.length === 0) {
        setImportFeedback({
          type: "error",
          summary:
            parsed.errors.length > 0
              ? "No employees were imported. Fix the errors below and try again."
              : "No valid employee rows were found in the CSV file.",
          errors: parsed.errors,
        });
        return;
      }

      const response = await importEmployees(parsed.employees);
      if (!response.success || !response.data) {
        setImportFeedback({
          type: "error",
          summary: response.message || "CSV import failed.",
          errors: parsedErrors,
        });
        return;
      }

      const allErrors = [...parsedErrors, ...(response.data.errors ?? [])];
      setImportFeedback({
        type: allErrors.length > 0 ? "warning" : "success",
        summary: `Imported ${response.data.imported} employee(s), skipped ${response.data.skipped}.`,
        errors: allErrors,
      });
      await fetchEmployees();
    } catch (error: unknown) {
      if (getApiErrorStatus(error) === 401) {
        notifyAdminUnauthorized();
        return;
      }
      setImportFeedback({
        type: "error",
        summary: getApiErrorMessage(
          error,
          "CSV import failed. Please try again.",
        ),
        errors: parsedErrors,
      });
    } finally {
      setImporting(false);
    }
  };

  return (
    <AdminLayout currentPage="employees">
      <div className="lg:px-[8.5%]">
        {/* Header */}
        <div className="mb-10">
          <h1 className="text-4xl font-bold text-slate-900 mb-2">Employees</h1>
          <p className="text-slate-600">
            Manage employee records, designations, and attendance PINs
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex gap-3 mb-4 flex-wrap items-center">
          <Button
            type="button"
            onClick={() => setAddDialogOpen(true)}
            className="gap-2 bg-orange-500 hover:bg-orange-600 text-white"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Add Employee
          </Button>

          <Button
            type="button"
            variant="outline"
            className="gap-2"
            disabled={importing}
            aria-busy={importing}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="w-4 h-4" aria-hidden="true" />
            {importing ? "Importing..." : "Import CSV"}
          </Button>
          <label htmlFor="csv-upload" className="sr-only">
            Import employees CSV file
          </label>
          <input
            ref={fileInputRef}
            id="csv-upload"
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            onChange={(event) => {
              void handleCSVImport(event);
            }}
            disabled={importing}
          />
          <p className="text-xs text-slate-500 w-full sm:w-auto">
            CSV columns (case-insensitive): employee_name or name, designation,
            email, pin. PIN is required.
          </p>
        </div>

        {statusMessage && (
          <div
            role="status"
            aria-live="polite"
            className="mb-6 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
          >
            {statusMessage}
          </div>
        )}

        {importFeedback && (
          <div
            role={importFeedback.type === "error" ? "alert" : "status"}
            aria-live={importFeedback.type === "error" ? "assertive" : "polite"}
            className={`mb-6 rounded-xl border px-4 py-3 text-sm ${
              importFeedback.type === "error"
                ? "border-red-200 bg-red-50 text-red-700"
                : importFeedback.type === "warning"
                  ? "border-amber-200 bg-amber-50 text-amber-800"
                  : "border-emerald-200 bg-emerald-50 text-emerald-800"
            }`}
          >
            <p className="font-medium">{importFeedback.summary}</p>
            {importFeedback.errors.length > 0 && (
              <ul className="mt-2 list-disc pl-5 space-y-1 max-h-48 overflow-y-auto">
                {importFeedback.errors.map((error, index) => (
                  <li key={`${index}-${error}`}>{error}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        {loadError && employees.length > 0 && (
          <div
            role="alert"
            className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            <span>{loadError}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                void fetchEmployees();
              }}
              disabled={loading}
            >
              Retry
            </Button>
          </div>
        )}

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
                <TableHead className="text-slate-900 font-semibold">
                  PIN Status
                </TableHead>
                <TableHead className="text-right text-slate-900 font-semibold">
                  Actions
                </TableHead>
              </TableRow>
            </TableHeader>

            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-12">
                    <div className="flex flex-col items-center justify-center space-y-3">
                      <div
                        className="w-8 h-8 border-4 border-orange-500 border-t-transparent rounded-full animate-spin"
                        aria-hidden="true"
                      />
                      <p className="text-slate-600 font-medium" role="status">
                        Loading employees...
                      </p>
                    </div>
                  </TableCell>
                </TableRow>
              ) : loadError && employees.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-12">
                    <div className="flex flex-col items-center justify-center gap-3">
                      <p role="alert" className="text-sm text-red-700">
                        {loadError}
                      </p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          void fetchEmployees();
                        }}
                      >
                        Retry
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ) : employees.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-12">
                    <p className="text-slate-600">No active employees found</p>
                  </TableCell>
                </TableRow>
              ) : (
                employees.map((employee) => (
                  <TableRow
                    key={employee.id}
                    className="border-slate-200 hover:bg-slate-50 transition-colors"
                  >
                    <TableCell className="text-slate-900 font-medium">
                      {employee.employee_name}
                    </TableCell>
                    <TableCell className="text-slate-600">
                      {employee.designation}
                    </TableCell>
                    <TableCell className="text-slate-600">
                      {employee.email || "-"}
                    </TableCell>
                    <TableCell>
                      <Badge
                        className={
                          employee.has_pin
                            ? "bg-emerald-100 text-emerald-700 border-0 rounded-full px-3 py-1"
                            : "bg-amber-100 text-amber-800 border-0 rounded-full px-3 py-1"
                        }
                      >
                        {employee.has_pin ? "PIN set" : "No PIN"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setPinTarget(employee)}
                          aria-label={
                            employee.has_pin
                              ? `Reset PIN for ${employee.employee_name}`
                              : `Set PIN for ${employee.employee_name}`
                          }
                        >
                          {employee.has_pin ? "Reset PIN" : "Set PIN"}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="text-red-600 hover:bg-red-50"
                          aria-label={`Delete ${employee.employee_name}`}
                          title={`Delete ${employee.employee_name}`}
                          onClick={() => {
                            setDeleteError("");
                            setDeleteTarget(employee);
                          }}
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      <AddEmployeeDialog
        open={addDialogOpen}
        onOpenChange={setAddDialogOpen}
        onSuccess={() => {
          setStatusMessage("Employee added successfully.");
          refreshAfterChange();
        }}
      />

      <SetPinDialog
        employee={pinTarget}
        open={pinTarget !== null}
        onOpenChange={(open) => {
          if (!open) setPinTarget(null);
        }}
        onSuccess={() => {
          const name = pinTarget?.employee_name;
          setStatusMessage(
            name ? `PIN updated for ${name}.` : "PIN updated successfully.",
          );
          refreshAfterChange();
        }}
      />

      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open && !deletingRef.current) {
            setDeleteTarget(null);
            setDeleteError("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Employee</DialogTitle>
            <DialogDescription>
              {deleteTarget
                ? `Deactivate ${deleteTarget.employee_name}? They will no longer appear in active employee lists or check-in search. Their attendance history is retained.`
                : "Deactivate this employee? Their attendance history is retained."}
            </DialogDescription>
          </DialogHeader>

          {deleteError && (
            <div
              role="alert"
              aria-live="assertive"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              {deleteError}
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={deleting}
              onClick={() => {
                setDeleteTarget(null);
                setDeleteError("");
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleting || !deleteTarget}
              aria-busy={deleting}
              onClick={() => {
                void handleDeleteEmployee();
              }}
            >
              {deleting ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}
