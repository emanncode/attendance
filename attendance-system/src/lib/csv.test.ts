import { describe, expect, it } from "vitest";
import { parseCsvRows, parseEmployeeCsv } from "./csv";

describe("parseCsvRows", () => {
  it("supports quoted commas, escaped quotes, and CRLF rows", () => {
    expect(parseCsvRows('name,designation\r\n"Doe, Jane","Ops ""Lead"""')).toEqual([
      ["name", "designation"],
      ["Doe, Jane", 'Ops "Lead"'],
    ]);
  });

  it("ignores blank rows and removes a UTF-8 BOM", () => {
    expect(parseCsvRows("\uFEFFname,pin\n\nA,123456\n")).toEqual([
      ["name", "pin"],
      ["A", "123456"],
    ]);
  });
});

describe("parseEmployeeCsv", () => {
  it("parses valid employees and keeps leading zeroes in PINs", () => {
    expect(
      parseEmployeeCsv("name,designation,email,pin\nAda,Engineer,ada@example.com,001234"),
    ).toEqual({
      employees: [
        {
          employee_name: "Ada",
          designation: "Engineer",
          email: "ada@example.com",
          pin: "001234",
        },
      ],
      errors: [],
    });
  });

  it("reports missing columns and invalid row data", () => {
    expect(parseEmployeeCsv("name,email\nAda,not-an-email")).toMatchObject({
      employees: [],
      errors: [expect.stringContaining("missing required column")],
    });
    expect(
      parseEmployeeCsv("name,designation,pin\nAda,Engineer,123"),
    ).toMatchObject({
      employees: [],
      errors: [expect.stringContaining("Row 2: PIN must be exactly 6 digits")],
    });
  });
});
