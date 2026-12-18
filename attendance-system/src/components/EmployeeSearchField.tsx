import { useEffect, useId, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { Input } from "./ui/input";
import {
  getApiErrorMessage,
  searchEmployees,
  type EmployeeSearchResult,
} from "@/services/api";

interface EmployeeSearchFieldProps {
  selected: EmployeeSearchResult | null;
  onSelect: (employee: EmployeeSearchResult | null) => void;
  disabled?: boolean;
  externalError?: string;
}

export default function EmployeeSearchField({
  selected,
  onSelect,
  disabled = false,
  externalError,
}: EmployeeSearchFieldProps) {
  const generatedId = useId();
  const inputId = `${generatedId}-employee-search`;
  const listboxId = `${generatedId}-employee-listbox`;
  const helpId = `${generatedId}-employee-help`;
  const errorId = `${generatedId}-employee-error`;

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<EmployeeSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [hasSearched, setHasSearched] = useState(false);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const requestIdRef = useRef(0);
  const previousSelectedRef = useRef<EmployeeSearchResult | null>(null);

  // Clear the typed query when the parent resets the selection (e.g. after submit).
  useEffect(() => {
    const previous = previousSelectedRef.current;
    if (previous && !selected && query === previous.employee_name) {
      setQuery("");
      setResults([]);
      setSearchError("");
      setHasSearched(false);
      setOpen(false);
      setActiveIndex(-1);
    }
    previousSelectedRef.current = selected;
  }, [selected, query]);

  useEffect(() => {
    const trimmed = query.trim();

    if (selected && selected.employee_name === query) {
      setResults([]);
      setSearchError("");
      setSearching(false);
      setHasSearched(false);
      setOpen(false);
      return;
    }

    if (trimmed.length < 2) {
      requestIdRef.current += 1;
      setResults([]);
      setSearchError("");
      setSearching(false);
      setHasSearched(false);
      setOpen(false);
      return;
    }

    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    setSearching(true);
    setSearchError("");
    setHasSearched(false);

    const timer = window.setTimeout(() => {
      searchEmployees(trimmed)
        .then((response) => {
          if (requestId !== requestIdRef.current) return;
          if (response.success && response.data) {
            setResults(response.data.slice(0, 10));
            setSearchError("");
            setActiveIndex(-1);
          } else {
            setResults([]);
            setSearchError(
              response.message ||
                "Could not search employees. Please try again.",
            );
          }
          setHasSearched(true);
          setOpen(true);
        })
        .catch((error: unknown) => {
          if (requestId !== requestIdRef.current) return;
          setResults([]);
          setSearchError(
            getApiErrorMessage(
              error,
              "Could not search employees. Please try again.",
            ),
          );
          setHasSearched(true);
          setOpen(true);
        })
        .finally(() => {
          if (requestId === requestIdRef.current) {
            setSearching(false);
          }
        });
    }, 300);

    return () => {
      window.clearTimeout(timer);
    };
  }, [query, selected]);

  const selectEmployee = (employee: EmployeeSearchResult) => {
    requestIdRef.current += 1;
    setQuery(employee.employee_name);
    onSelect(employee);
    setResults([]);
    setSearchError("");
    setSearching(false);
    setHasSearched(false);
    setOpen(false);
    setActiveIndex(-1);
  };

  const handleInputChange = (value: string) => {
    setQuery(value);
    setActiveIndex(-1);
    if (selected && value !== selected.employee_name) {
      onSelect(null);
    }
    if (value.trim().length < 2) {
      requestIdRef.current += 1;
      setResults([]);
      setSearchError("");
      setSearching(false);
      setHasSearched(false);
      setOpen(false);
    } else {
      setOpen(true);
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      if (results.length === 0) return;
      event.preventDefault();
      setOpen(true);
      setActiveIndex((index) => (index + 1) % results.length);
    } else if (event.key === "ArrowUp") {
      if (results.length === 0) return;
      event.preventDefault();
      setOpen(true);
      setActiveIndex((index) =>
        index <= 0 ? results.length - 1 : index - 1,
      );
    } else if (event.key === "Enter") {
      if (open && activeIndex >= 0 && results[activeIndex]) {
        event.preventDefault();
        selectEmployee(results[activeIndex]);
      }
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  };

  const trimmedLength = query.trim().length;
  const showDropdown =
    open &&
    !disabled &&
    trimmedLength >= 2 &&
    (searching || Boolean(searchError) || hasSearched || results.length > 0);
  const activeOptionId =
    activeIndex >= 0 && results[activeIndex]
      ? `${generatedId}-option-${results[activeIndex].id}`
      : undefined;
  const describedBy = [
    helpId,
    externalError ? errorId : null,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      className="space-y-2 relative"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setOpen(false);
        }
      }}
    >
      <label htmlFor={inputId} className="text-sm font-medium text-text">
        Full Name *
      </label>
      <div className="relative">
        <Input
          id={inputId}
          type="text"
          placeholder="Start typing your name..."
          value={query}
          onChange={(event) => handleInputChange(event.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => {
            if (trimmedLength >= 2 && !selected) setOpen(true);
          }}
          disabled={disabled}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={showDropdown}
          aria-controls={listboxId}
          aria-activedescendant={activeOptionId}
          aria-invalid={externalError ? true : undefined}
          aria-describedby={describedBy}
          autoComplete="off"
        />
        {searching && (
          <Loader2
            className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-slate-400"
            aria-hidden="true"
          />
        )}
      </div>
      <p id={helpId} className="text-xs text-text-muted">
        Type at least 2 characters, then select your name from the results.
      </p>
      {externalError && (
        <p id={errorId} role="alert" className="text-xs text-danger-dark">
          {externalError}
        </p>
      )}

      {showDropdown && (
        <div className="absolute z-20 w-full mt-1 bg-white border border-border rounded-lg shadow-lg max-h-56 overflow-y-auto">
          {searching ? (
            <p
              role="status"
              aria-live="polite"
              className="px-4 py-3 text-sm text-slate-500"
            >
              Searching employees...
            </p>
          ) : searchError ? (
            <p role="alert" className="px-4 py-3 text-sm text-danger-dark">
              {searchError}
            </p>
          ) : results.length > 0 ? (
            <div role="listbox" id={listboxId} aria-label="Employee results">
              {results.map((employee, index) => (
                <button
                  key={employee.id}
                  id={`${generatedId}-option-${employee.id}`}
                  type="button"
                  role="option"
                  aria-selected={index === activeIndex}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => selectEmployee(employee)}
                  className={`w-full px-4 py-2 text-left text-sm hover:bg-slate-50 focus:bg-slate-50 focus:outline-none ${
                    index === activeIndex ? "bg-slate-50" : ""
                  }`}
                >
                  <span className="block font-medium text-slate-900">
                    {employee.employee_name}
                  </span>
                  <span className="block text-xs text-slate-500">
                    {employee.designation}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p
              role="status"
              aria-live="polite"
              className="px-4 py-3 text-sm text-slate-500"
            >
              No employees found. Check the spelling and try again.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
