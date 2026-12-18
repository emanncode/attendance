# Rouvoo Attendance System - Frontend

A modern, responsive attendance management dashboard built with React, TypeScript, and Vite.

## Features

- **Check-In/Out Interface**: Easy-to-use forms for employees with location capture.
- **Admin Dashboard**: Real-time monitoring of employee status, attendance charts, and record management.
- **Employee Management**: Add, delete, and import employees.
- **Geolocation**: Automatically captures and validates user location during check-in.
- **Export**: Generate CSV reports of attendance data.
- **Responsive Design**: Polished UI that works on mobile, tablet, and desktop.

## Tech Stack

- **Framework**: React 19 (TypeScript)
- **Build Tool**: Vite
- **Styling**: Tailwind CSS 4
- **State/Data**: Axios, React Hook Form, Zod
- **UI Components**: Radix UI, Lucide Icons, Recharts
- **Date Handling**: date-fns

## Getting Started

1.  **Install Dependencies**:
    ```bash
    npm install
    ```

2.  **Configuration**:
    Check `src/services/api.ts` to ensure the `API_BASE_URL` points to your backend (default is `http://localhost:8000`).

3.  **Run Development Server**:
    ```bash
    npm run dev
    ```

4.  **Build for Production**:
    ```bash
    npm run build
    ```

## Project Structure

- `src/components`: Reusable UI components and forms.
- `src/pages`: Main application views (Home, Admin, Employees).
- `src/services`: API client and interface definitions.
- `src/types`: TypeScript types and interfaces.
- `src/lib`: Utility functions.

## Connection to Backend

The frontend expects a PHP backend running at `http://localhost:8000`. Ensure the backend server is started using its `serve.sh` script to handle routing correctly.

## License
MIT
