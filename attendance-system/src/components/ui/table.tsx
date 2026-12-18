import * as React from "react";

import { cn } from "@/lib/utils";

function Table({
  className,
  ...props
}: React.ComponentProps<"table">) {
  return (
    <div
      data-slot="table-container"
      className="
        relative
        w-full
        overflow-x-auto
        rounded-[28px]
        border
        border-white/5
        bg-white/3
        backdrop-blur-xl
        shadow-[0_10px_40px_rgba(0,0,0,0.08)]
      "
    >
      <table
        data-slot="table"
        className={cn(
          "w-full caption-bottom text-sm text-zinc-200",
          className,
        )}
        {...props}
      />
    </div>
  );
}

function TableHeader({
  className,
  ...props
}: React.ComponentProps<"thead">) {
  return (
    <thead
      data-slot="table-header"
      className={cn(
        "bg-white/2 backdrop-blur-md [&_tr]:border-b [&_tr]:border-white/5", className,
      )}
      {...props}
    />
  );
}

function TableBody({
  className,
  ...props
}: React.ComponentProps<"tbody">) {
  return (
    <tbody
      data-slot="table-body"
      className={cn(
        "[&_tr:last-child]:border-0", className,
      )}
      {...props}
    />
  );
}

function TableFooter({
  className,
  ...props
}: React.ComponentProps<"tfoot">) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn(
        "border-t border-white/5 bg-white/3 font-medium", className,
      )}
      {...props}
    />
  );
}

function TableRow({
  className,
  ...props
}: React.ComponentProps<"tr">) {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        "border-b border-white/5 transition-all duration-300 hover:bg-white/3 hover:backdrop-blur-md data-[state=selected]:bg-orange-500/10",className,
      )}
      {...props}
    />
  );
}

function TableHead({
  className,
  ...props
}: React.ComponentProps<"th">) {
  return (
    <th
      data-slot="table-head"
      className={cn(
        "h-14 px-6 text-left align-middle whitespace-nowrap font-semibold text-[11px] uppercase tracking-[0.18em]text-zinc-400", className,
      )}
      {...props}
    />
  );
}

function TableCell({
  className,
  ...props
}: React.ComponentProps<"td">) {
  return (
    <td
      data-slot="table-cell"
      className={cn(
        " px-6 py-5 align-middle whitespace-nowrap text-sm text-zinc-200", className,
      )}
      {...props}
    />
  );
}

function TableCaption({
  className,
  ...props
}: React.ComponentProps<"caption">) {
  return (
    <caption
      data-slot="table-caption"
      className={cn(
        "py-4 text-sm text-zinc-500 ", className,
      )}
      {...props}
    />
  );
}

export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
  TableCaption,
};