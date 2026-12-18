import type { ImportEmployeeRow } from "@/services/api";

export const MAX_CSV_FILE_BYTES = 1024 * 1024;

export interface ParsedEmployeeCsv {
  employees: ImportEmployeeRow[];
  errors: string[];
}

/**
 * Parses CSV text into rows. Handles quoted fields, escaped quotes (""),
 * commas/newlines inside quotes, and LF/CRLF/CR line endings.
 */
export function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  const source = text.replace(/^\uFEFF/, "");
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  const pushField = () => {
    row.push(field);
    field = "";
  };

  const pushRow = () => {
    pushField();
    const hasContent = row.some((cell) => cell.trim() !== "");
    if (hasContent) rows.push(row);
    row = [];
  };

  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];

    if (inQuotes) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"' && field === "") {
      inQuotes = true;
    } else if (char === ",") {
      pushField();
    } else if (char === "\r") {
      if (source[i + 1] === "\n") i += 1;
      pushRow();
    } else if (char === "\n") {
      pushRow();
    } else {
      field += char;
    }
  }

  if (field !== "" || row.length > 0) {
    pushRow();
  }

  return rows;
}

function normalizeHeader(header: string): string {
  return header.trim().toLowerCase().replace(/\s+/g, "_");
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PIN_PATTERN = /^\d{6}$/;

export function parseEmployeeCsv(text: string): ParsedEmployeeCsv {
  const rows = parseCsvRows(text);
  const errors: string[] = [];
  const employees: ImportEmployeeRow[] = [];

  if (rows.length === 0) {
    return { employees, errors: ["The CSV file is empty."] };
  }

  const headers = rows[0].map(normalizeHeader);
  const findColumn = (...names: string[]) =>
    headers.findIndex((header) => names.includes(header));

  const nameIndex = findColumn("employee_name", "name");
  const designationIndex = findColumn("designation");
  const emailIndex = findColumn("email");
  const pinIndex = findColumn("pin");

  const missingColumns: string[] = [];
  if (nameIndex === -1) missingColumns.push("employee_name (or name)");
  if (designationIndex === -1) missingColumns.push("designation");
  if (pinIndex === -1) missingColumns.push("pin");
  if (missingColumns.length > 0) {
    return {
      employees,
      errors: [
        `CSV header is missing required column(s): ${missingColumns.join(", ")}.`,
      ],
    };
  }

  const dataRows = rows.slice(1);
  if (dataRows.length === 0) {
    return {
      employees,
      errors: ["The CSV file does not contain any employee rows."],
    };
  }

  dataRows.forEach((cells, index) => {
    const rowNumber = index + 2;
    const name = (cells[nameIndex] ?? "").trim();
    const designation = (cells[designationIndex] ?? "").trim();
    const email = emailIndex >= 0 ? (cells[emailIndex] ?? "").trim() : "";
    const pin = (cells[pinIndex] ?? "").trim();

    const rowErrors: string[] = [];
    if (!name) rowErrors.push("employee name is required");
    if (!designation) rowErrors.push("designation is required");
    if (!PIN_PATTERN.test(pin)) {
      rowErrors.push("PIN must be exactly 6 digits");
    }
    if (email && !EMAIL_PATTERN.test(email)) {
      rowErrors.push("email address is not valid");
    }

    if (rowErrors.length > 0) {
      errors.push(`Row ${rowNumber}: ${rowErrors.join("; ")}.`);
      return;
    }

    const employee: ImportEmployeeRow = {
      employee_name: name,
      designation,
      pin,
    };
    if (email) employee.email = email;
    employees.push(employee);
  });

  return { employees, errors };
}
