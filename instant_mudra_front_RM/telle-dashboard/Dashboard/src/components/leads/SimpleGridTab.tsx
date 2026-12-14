import React, { useEffect, useRef, useState, Fragment } from "react";
import type { ReactNode } from "react";
import { TwoColGrid } from "../../components/ui/TwoColGrid";

export function SimpleGridTab({ rows }: { rows: { label: string; value: string }[][] }) {
  return (
    <div className="bg-white border border-gray-200 rounded overflow-hidden">
      <TwoColGrid rows={rows} />
    </div>
  );
}
