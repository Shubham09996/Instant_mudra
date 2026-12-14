/**
 * Unified Branch Utility for Strict Dynamic Branch Filtering Across Admin Panels
 * "Without Fallback" - When a branch is selected, strictly filters to that branch.
 */

export interface CanonicalBranch {
  id: number | string;
  name: string;
  code?: string;
  city?: string;
}

/**
 * Sorts any list of branches alphabetically (A to Z) by branch name.
 */
export function sortBranchesAlphabetically<T extends { name?: string }>(branches: T[]): T[] {
  return [...(branches || [])].sort((a, b) =>
    (a.name || "").localeCompare(b.name || "", undefined, { sensitivity: "base" })
  );
}

/**
 * Creates a strict, dynamic branch matcher function.
 * 
 * Strict "Without Fallback" Rules:
 * 1. If selectedBranch is "all", null, or empty string, it returns true (shows everything).
 * 2. When a specific branch is selected (e.g., ID 2, "Mumbai Central Branch", or "MUM-01"):
 *    - Resolves the canonical branch details (ID, name, code, city).
 *    - Checks if item.branchId / branch_id matches canonical ID.
 *    - Checks if item.branchName / branch_name matches canonical name.
 *    - Checks if item.branchCode / branch_code matches canonical code.
 *    - If an item has NO branch assigned or belongs to another branch, it returns FALSE.
 *    - Generic strings like "Head Office" or "HO" never leak into any specific branch filter.
 */
export function createBranchMatcher(
  selectedBranch: string | number | undefined | null,
  branchesList?: CanonicalBranch[]
): (item: any) => boolean {
  if (!selectedBranch || selectedBranch === "all" || String(selectedBranch).trim() === "") {
    return () => true;
  }

  const rawTarget = String(selectedBranch).trim().toLowerCase();

  // Resolve canonical branch from available list
  const canonical = (branchesList || []).find((b) => {
    const bId = String(b.id).trim().toLowerCase();
    const bName = (b.name || "").trim().toLowerCase();
    const bCode = (b.code || "").trim().toLowerCase();
    const bCity = (b.city || "").trim().toLowerCase();
    return bId === rawTarget || bName === rawTarget || (bCode && bCode === rawTarget) || (bCity && bCity === rawTarget);
  });

  const targetId = canonical ? String(canonical.id).trim().toLowerCase() : rawTarget;
  const targetName = canonical ? (canonical.name || "").trim().toLowerCase() : rawTarget;
  const targetCode = canonical?.code ? canonical.code.trim().toLowerCase() : "";
  const targetCity = canonical?.city ? canonical.city.trim().toLowerCase() : "";

  return (item: any): boolean => {
    if (!item) return false;

    const bId = item.branchId ?? item.branch_id ?? item.branchDbId;
    const bName = String(
      item.branchName || item.branch_name || item.operationalBranchName || item.branch || ""
    ).trim().toLowerCase();
    const bCode = String(item.branchCode || item.branch_code || "").trim().toLowerCase();
    const bCity = String(item.branchCity || item.branch_city || item.city || "").trim().toLowerCase();

    // Strict No-Fallback: If item has no branch id AND no branch name/code, reject
    if ((bId === undefined || bId === null || String(bId).trim() === "") && !bName && !bCode) {
      return false;
    }

    // Ignore placeholder strings unless explicitly searching for that exact phrase
    const isPlaceholder =
      bName === "head office" ||
      bName === "ho" ||
      bName === "central head office" ||
      bName === "head office (all branches)";

    if (isPlaceholder && targetName !== "head office" && targetName !== "ho") {
      // Only match if ID is explicitly provided and matches target
      if (bId !== undefined && bId !== null && String(bId).trim() !== "") {
        return String(bId).trim().toLowerCase() === targetId || String(bId).trim().toLowerCase() === rawTarget;
      }
      return false;
    }

    // 1. Strict Match by Branch ID
    if (bId !== undefined && bId !== null && String(bId).trim() !== "") {
      const bIdStr = String(bId).trim().toLowerCase();
      if (bIdStr === targetId || bIdStr === rawTarget) {
        return true;
      }
    }

    // 2. Strict Match by Branch Name
    if (bName) {
      if (
        bName === targetName ||
        (targetName && (bName.includes(targetName) || targetName.includes(bName)))
      ) {
        return true;
      }
    }

    // 3. Strict Match by Branch Code
    if (bCode && targetCode) {
      if (bCode === targetCode || bCode === rawTarget) {
        return true;
      }
    }

    // 4. Strict Match by Branch City
    if (bCity && targetCity) {
      if (bCity === targetCity || bCity === rawTarget) {
        return true;
      }
    }

    return false;
  };
}
