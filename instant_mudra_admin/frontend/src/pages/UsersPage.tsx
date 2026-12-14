import { useState, useEffect } from "react";
import * as XLSX from "xlsx";
import { KPI } from "../components/common/KPI";
import { Bdg } from "../components/common/Badge";
import { Modal } from "../components/common/Modal";
import { TeamMember } from "../types";
import staffService from "../services/staffService";
import branchService, { Branch, BranchTL } from "../services/branchService";

export function UsersPage() {
  const [members, setMembers] = useState<(TeamMember & { panel: string })[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [createModal, setCreateModal] = useState(false);
  const [editM, setEditM] = useState<(TeamMember & { panel: string }) | null>(null);
  const [editForm, setEditForm] = useState({ name: "", email: "", phone: "", role: "TELECALLER", branch_id: "", team_leader_id: "" });
  const [editBranchTLs, setEditBranchTLs] = useState<BranchTL[]>([]);
  const [loadingEditTLs, setLoadingEditTLs] = useState(false);

  // Bulk Staff Upload State
  const [bulkModal, setBulkModal] = useState(false);
  const [bulkFile, setBulkFile] = useState<File | null>(null);
  const [bulkRows, setBulkRows] = useState<any[]>([]);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [bulkImporting, setBulkImporting] = useState(false);
  const [bulkResult, setBulkResult] = useState<{
    total: number;
    created: number;
    updated: number;
    skipped: number;
    errors: string[];
    importedRecords?: any[];
  } | null>(null);

  // Password Reset Modal State
  const [resetPassM, setResetPassM] = useState<(TeamMember & { panel: string }) | null>(null);
  const [newPass, setNewPass] = useState(`FriendlySalary@${new Date().getFullYear()}`);

  // Delete Confirmation Modal State
  const [deleteM, setDeleteM] = useState<(TeamMember & { panel: string }) | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Search & Filters
  const [search, setSearch] = useState("");
  const [pf, setPf] = useState("all");
  const [branchFilter, setBranchFilter] = useState("all");

  // Form State with Strict Hierarchy
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    role: "TELECALLER",
    branch_id: "",
    team_leader_id: "",
    password: `FriendlySalary@${new Date().getFullYear()}`
  });
  const [branchTLs, setBranchTLs] = useState<BranchTL[]>([]);
  const [loadingTLs, setLoadingTLs] = useState(false);

  const [loading, setLoading] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const handleConfirmDelete = async () => {
    if (!deleteM) return;
    setDeleting(true);
    const res = await staffService.deleteEmployee(deleteM.panel, deleteM.id);
    if (res.success) {
      showToast(`✅ ${deleteM.name} (${deleteM.id}) permanently deleted.`);
      setDeleteM(null);
      await loadStaff();
    } else {
      showToast(`❌ ${res.message || "Failed to delete employee"}`);
    }
    setDeleting(false);
  };

  const loadStaff = async () => {
    setLoading(true);
    try {
      const [res, branchRes] = await Promise.all([
        staffService.getAllStaff(),
        branchService.getBranches()
      ]);
      if (Array.isArray(res)) {
        setMembers(res);
      }
      if (branchRes.success && Array.isArray(branchRes.data)) {
        setBranches(branchRes.data);
      }
    } catch (err) {
      console.warn("Failed to load staff / branch data:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStaff();
  }, []);

  const PLABEL: Record<string, string> = {
    admin: "👑 Executive Administrators & Board",
    branch_manager: "🏢 Branch Manager (BM)",
    team_leader: "🛡️ All Team Leaders (TL)",
    rm_tl: "Telecaller / RM Team Leader",
    collection_tl: "Collection Team Leader",
    credit_tl: "Credit Underwriting Team Leader",
    telecaller: "Telecaller Team",
    credit: "Credit Underwriting",
    sanction: "Sanction Team",
    field: "Field Officer Team",
    accountant: "Accounts & Disbursal",
    collection: "Collection Team",
    collection_manager: "Collection Manager",
    mis: "MIS Officer",
  };
  const PANELS = Object.keys(PLABEL);

  const isTLRole = (r?: string) => {
    if (!r) return false;
    const clean = String(r).toUpperCase().trim();
    return clean === "TEAM_LEADER" ||
           clean === "TL" ||
           clean === "COLLECTION_TEAM_LEADER" ||
           clean === "COLLECTION_TL" ||
           clean === "CREDIT_TEAM_LEADER" ||
           clean === "CREDIT_TL" ||
           clean === "SANCTION_TEAM_LEADER" ||
           clean === "SANCTION_TL" ||
           clean.includes("TEAM_LEADER") ||
           clean.endsWith("_TL");
  };

  const ROLE_OPTIONS = [
    { value: "ADMIN", label: "👑 System Administrator (Admin)", panel: "admin" },
    { value: "BRANCH_MANAGER", label: "👑 Branch Manager (BM)", isBM: true },
    { value: "TEAM_LEADER", label: "🛡️ Telecaller / RM Team Leader (TL)", isTL: true, tlDept: "TELECALLER" },
    { value: "COLLECTION_TEAM_LEADER", label: "⚖️ Collection Team Leader (TL)", isTL: true, tlDept: "COLLECTION" },
    { value: "CREDIT_TEAM_LEADER", label: "🔍 Credit Underwriting Team Leader (TL)", isTL: true, tlDept: "CREDIT" },
    { value: "TELECALLER", label: "📞 Telecaller (RM)", panel: "telecaller" },
    { value: "CREDIT", label: "🔍 Credit Underwriting", panel: "credit" },
    { value: "SANCTION", label: "🏦 Sanction Team", panel: "sanction" },
    { value: "FIELD", label: "📍 Field Officer", panel: "field" },
    { value: "ACCOUNTANT", label: "💰 Accounts & Disbursal", panel: "accountant" },
    { value: "COLLECTION", label: "⚖️ Collection Officer", panel: "collection" },
    { value: "COLLECTION_MANAGEMENT", label: "💼 Collection Manager", panel: "collection_manager" },
    { value: "MIS", label: "📊 MIS Officer", panel: "mis" },
  ];

  const handleBranchSelectInModal = async (branchIdStr: string) => {
    setForm(f => ({ ...f, branch_id: branchIdStr, team_leader_id: "" }));
    if (branchIdStr) {
      setLoadingTLs(true);
      try {
        const tls = await branchService.getBranchTLs(branchIdStr);
        setBranchTLs(tls);
      } catch (err) {
        console.error("Failed to load TLs for branch:", err);
        setBranchTLs([]);
      } finally {
        setLoadingTLs(false);
      }
    } else {
      setBranchTLs([]);
    }
  };

  const handleRoleSelectInModal = (roleStr: string) => {
    setForm(f => ({ ...f, role: roleStr, team_leader_id: "" }));
    if (form.branch_id && roleStr !== "BRANCH_MANAGER" && !isTLRole(roleStr)) {
      handleBranchSelectInModal(form.branch_id);
    }
  };

  const filtered = members.filter(m => {
    const q = search.toLowerCase();
    const matchesSearch =
      m.name.toLowerCase().includes(q) ||
      m.id.toLowerCase().includes(q) ||
      m.email.toLowerCase().includes(q) ||
      (m.branch_name && m.branch_name.toLowerCase().includes(q));

    const cleanRole = String(m.role || "").toUpperCase().trim();
    const cleanPanel = String(m.panel || "").toLowerCase().trim();
    const isAdmin = cleanRole === "ADMIN" || cleanRole === "SUPERADMIN" || cleanRole === "SUPER_ADMIN" || cleanPanel === "admin";

    let matchesPanel = pf === "all";
    if (!matchesPanel) {
      if (pf === "admin") {
        matchesPanel = isAdmin;
      } else if (pf === "branch_manager") {
        matchesPanel = cleanRole === "BRANCH_MANAGER" || cleanPanel === "branch_manager";
      } else if (pf === "team_leader") {
        matchesPanel = isTLRole(m.role || "") || cleanPanel === "team_leader" || cleanPanel === "collection_team_leader";
      } else if (pf === "rm_tl") {
        matchesPanel = cleanRole === "TEAM_LEADER" || cleanRole === "TL" || cleanRole === "RM_TL" || cleanRole === "TELECALLER_TL" || (cleanRole.includes("TL") && !cleanRole.includes("COLLECTION") && !cleanRole.includes("CREDIT"));
      } else if (pf === "collection_tl") {
        matchesPanel = cleanRole === "COLLECTION_TEAM_LEADER" || cleanRole === "COLLECTION_TL" || (cleanRole.includes("COLLECTION") && cleanRole.includes("TL"));
      } else if (pf === "credit_tl") {
        matchesPanel = cleanRole === "CREDIT_TEAM_LEADER" || cleanRole === "CREDIT_TL" || (cleanRole.includes("CREDIT") && cleanRole.includes("TL"));
      } else {
        matchesPanel = cleanPanel === pf.toLowerCase() || cleanRole === pf.toUpperCase();
      }
    }
    const matchesBranch = branchFilter === "all" || (isAdmin && pf === "admin") || String(m.branch_id) === String(branchFilter);
    return matchesSearch && matchesPanel && matchesBranch;
  });

  const toggle = async (m: typeof members[0], st: "Active" | "Locked" | "Disabled") => {
    setMembers(p => p.map(item => (item.id === m.id ? { ...item, status: st } : item)));
    const ok = await staffService.updateStatus(m.panel, m.id, st);
    if (ok) {
      showToast(`${m.name} (${m.id}) status set to ${st}`);
    } else {
      showToast(`Failed to update status for ${m.name}`);
      loadStaff();
    }
  };

  const handleOpenEdit = async (m: typeof members[0]) => {
    setEditM(m);
    const branchIdStr = m.branch_id ? String(m.branch_id) : "";
    setEditForm({
      name: m.name || "",
      email: m.email || "",
      phone: m.phone === "—" ? "" : m.phone || "",
      role: m.role || "TELECALLER",
      branch_id: branchIdStr,
      team_leader_id: m.team_leader_id ? String(m.team_leader_id) : "",
    });
    if (branchIdStr) {
      setLoadingEditTLs(true);
      try {
        const tls = await branchService.getBranchTLs(branchIdStr);
        setEditBranchTLs(tls.filter(t => String(t.id) !== String((m as any).dbId || m.id)));
      } catch {
        setEditBranchTLs([]);
      } finally {
        setLoadingEditTLs(false);
      }
    } else {
      setEditBranchTLs([]);
    }
  };

  const handleEditBranchSelect = async (bId: string) => {
    setEditForm(f => ({ ...f, branch_id: bId, team_leader_id: "" }));
    if (bId) {
      setLoadingEditTLs(true);
      try {
        const tls = await branchService.getBranchTLs(bId);
        setEditBranchTLs(tls.filter(t => editM ? String(t.id) !== String((editM as any).dbId || editM.id) : true));
      } catch {
        setEditBranchTLs([]);
      } finally {
        setLoadingEditTLs(false);
      }
    } else {
      setEditBranchTLs([]);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editM) return;
    setLoading(true);
    const selectedBranch = branches.find(b => String(b.id) === String(editForm.branch_id));
    const payload = {
      name: editForm.name.trim(),
      email: editForm.email.trim(),
      phone: editForm.phone.trim(),
      role: editForm.role,
      branch_id: editForm.branch_id ? Number(editForm.branch_id) : null,
      branch_manager_id: selectedBranch?.manager_id || null,
      team_leader_id: editForm.team_leader_id ? Number(editForm.team_leader_id) : null,
    };
    const ok = await staffService.updateProfile(editM.panel, editM.id, payload);
    if (ok) {
      showToast(`✅ Profile and role updated successfully for ${editForm.name}`);
      setEditM(null);
      await loadStaff();
    } else {
      showToast(`❌ Failed to update profile`);
    }
    setLoading(false);
  };

  // Password Reset (Any Officer)
  const handleOpenResetPass = (m: typeof members[0]) => {
    setResetPassM(m);
    setNewPass(`FriendlySalary@${new Date().getFullYear()}`);
  };

  const handleConfirmResetPass = async () => {
    if (!resetPassM) return;
    if (!newPass.trim()) {
      showToast("Password cannot be empty");
      return;
    }
    setLoading(true);
    const ok = await staffService.resetPassword(resetPassM.panel, resetPassM.id, { password: newPass.trim() });
    if (ok) {
      showToast(`Password reset to '${newPass.trim()}' for ${resetPassM.name}`);
      setResetPassM(null);
    } else {
      showToast(`Failed to reset password for ${resetPassM.name}`);
    }
    setLoading(false);
  };

  const isSelectedRoleAdmin = form.role === "ADMIN" || form.role === "SUPER_ADMIN";
  const isCentralRole = isSelectedRoleAdmin || form.role === "MIS" || form.role === "ACCOUNTANT" || form.role === "OPERATIONS" || form.role === "SANCTION";
  const isSelectedRoleBM = form.role === "BRANCH_MANAGER";
  const isSelectedRoleTL = isTLRole(form.role);
  const isSelectedRoleCM = form.role === "COLLECTION_MANAGEMENT";
  const isStaffRole = !isCentralRole && !isSelectedRoleBM && !isSelectedRoleTL && !isSelectedRoleCM;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      showToast("❌ Full Name cannot be empty");
      return;
    }
    if (!form.email.trim()) {
      showToast("❌ Email Address cannot be empty");
      return;
    }
    if (!form.password.trim()) {
      showToast("❌ Password cannot be empty");
      return;
    }
    if (!isCentralRole && !form.branch_id) {
      showToast("❌ Please select an Operating Branch first");
      return;
    }

    setLoading(true);
    const selectedBranch = branches.find(b => String(b.id) === String(form.branch_id));
    const payload = {
      name: form.name.trim(),
      email: form.email.trim(),
      phone: form.phone.trim(),
      role: form.role,
      panel: isSelectedRoleAdmin ? "admin" : isSelectedRoleBM ? "branch_manager" : isSelectedRoleTL ? "team_leader" : form.role.toLowerCase(),
      branch_id: form.branch_id ? Number(form.branch_id) : null,
      team_leader_id: form.team_leader_id ? Number(form.team_leader_id) : null,
      branch_manager_id: selectedBranch?.manager_id || null,
      password: form.password.trim()
    };

    const res = await staffService.createEmployee(payload);
    if (res.success) {
      await loadStaff();
      setCreateModal(false);
      showToast(`✅ ${form.name} provisioned successfully${selectedBranch?.name ? ` in ${selectedBranch.name}` : " (Head Office / Central Access)"}`);
      setForm({
        name: "",
        email: "",
        phone: "",
        role: "TELECALLER",
        branch_id: "",
        team_leader_id: "",
        password: `FriendlySalary@${new Date().getFullYear()}`
      });
      setBranchTLs([]);
    } else {
      showToast(`❌ ${res.message || "Failed to provision employee"}`);
    }
    setLoading(false);
  };

  // 1. Download Official Excel Roster Template
  const handleDownloadTemplate = () => {
    const templateData = [
      {
        "Employee Code": "TL-001",
        "Full Name": "Vikas Sharma",
        "Official Email": "vikas.tl@friendlysalary.com",
        "Phone Number": "9811001100",
        "Role": "Team Leader",
        "Branch": "Delhi Central Branch",
        "Team Leader": "",
        "Password": "FriendlySalary@2026",
        "Status": "ACTIVE"
      },
      {
        "Employee Code": "TC-101",
        "Full Name": "Priya Singh",
        "Official Email": "priya.s@friendlysalary.com",
        "Phone Number": "9822002200",
        "Role": "Telecaller",
        "Branch": "Delhi Central Branch",
        "Team Leader": "Vikas Sharma",
        "Password": "FriendlySalary@2026",
        "Status": "ACTIVE"
      },
      {
        "Employee Code": "CR-201",
        "Full Name": "Amit Verma",
        "Official Email": "amit.v@friendlysalary.com",
        "Phone Number": "9833003300",
        "Role": "Credit",
        "Branch": "Delhi Central Branch",
        "Team Leader": "Vikas Sharma",
        "Password": "FriendlySalary@2026",
        "Status": "ACTIVE"
      },
      {
        "Employee Code": "MIS-301",
        "Full Name": "Sunil Kumar",
        "Official Email": "sunil.k@friendlysalary.com",
        "Phone Number": "9844004400",
        "Role": "MIS",
        "Branch": "Delhi Central Branch",
        "Team Leader": "",
        "Password": "FriendlySalary@2026",
        "Status": "ACTIVE"
      },
      {
        "Employee Code": "COL-401",
        "Full Name": "Ramesh Patel",
        "Official Email": "ramesh.p@friendlysalary.com",
        "Phone Number": "9855005500",
        "Role": "Collection",
        "Branch": "Delhi Central Branch",
        "Team Leader": "",
        "Password": "FriendlySalary@2026",
        "Status": "ACTIVE"
      },
      {
        "Employee Code": "ACC-501",
        "Full Name": "Neha Gupta",
        "Official Email": "neha.g@friendlysalary.com",
        "Phone Number": "9866006600",
        "Role": "Accountant",
        "Branch": "Delhi Central Branch",
        "Team Leader": "",
        "Password": "FriendlySalary@2026",
        "Status": "ACTIVE"
      },
      {
        "Employee Code": "BM-001",
        "Full Name": "Rajesh Kumar",
        "Official Email": "rajesh.bm@friendlysalary.com",
        "Phone Number": "9877007700",
        "Role": "Branch Manager",
        "Branch": "Delhi Central Branch",
        "Team Leader": "",
        "Password": "FriendlySalary@2026",
        "Status": "ACTIVE"
      }
    ];

    const ws = XLSX.utils.json_to_sheet(templateData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Staff_Roster");
    XLSX.writeFile(wb, "FriendlySalary_300_Staff_Roster_Template.xlsx");
    showToast("📥 Staff Excel template downloaded. Fill details and upload.");
  };

  // 2. Parse Excel or CSV spreadsheet client-side
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setBulkFile(file);
    setBulkResult(null);
    setBulkError(null);

    if (file.size === 0) {
      setBulkError(`⚠️ The selected file "${file.name}" is completely empty (0.0 KB). Please select the original Excel file containing staff data.`);
      setBulkRows([]);
      showToast("❌ Uploaded file is empty (0.0 KB)");
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => {
      setBulkError(`❌ Unable to read "${file.name}". Please ensure the file is not corrupted or open in another program.`);
      setBulkRows([]);
      showToast("❌ Failed to read file");
    };

    reader.onload = (evt) => {
      try {
        const buffer = evt.target?.result as ArrayBuffer;
        if (!buffer || buffer.byteLength === 0) {
          setBulkError(`⚠️ The selected file "${file.name}" has 0 bytes of content.`);
          setBulkRows([]);
          return;
        }

        const dataArr = new Uint8Array(buffer);
        const wb = XLSX.read(dataArr, { type: 'array' });
        const wsname = wb.SheetNames[0];
        if (!wsname) {
          setBulkError("⚠️ No valid sheets found in this Excel workbook.");
          setBulkRows([]);
          return;
        }

        const ws = wb.Sheets[wsname];
        const data: any[] = XLSX.utils.sheet_to_json(ws, { defval: "" });

        if (!data || data.length === 0) {
          setBulkError(`⚠️ The sheet "${wsname}" in "${file.name}" contains 0 data rows.`);
          showToast("❌ Uploaded spreadsheet appears to be empty.");
          setBulkRows([]);
          return;
        }

        const seenEmails = new Set<string>();

        // Flexible key finder across varied Excel headers
        const findVal = (obj: Record<string, any>, patterns: string[], excludeKeywords: string[] = []): any => {
          if (!obj || typeof obj !== "object") return "";
          // 1. Exact or prefix match
          for (const pat of patterns) {
            for (const key of Object.keys(obj)) {
              const cleanKey = key.trim().toLowerCase();
              if (excludeKeywords.some(ex => cleanKey.includes(ex))) continue;
              if (cleanKey === pat.toLowerCase()) return obj[key];
            }
          }
          // 2. Substring match
          for (const pat of patterns) {
            for (const key of Object.keys(obj)) {
              const cleanKey = key.trim().toLowerCase();
              if (excludeKeywords.some(ex => cleanKey.includes(ex))) continue;
              if (cleanKey.includes(pat.toLowerCase())) return obj[key];
            }
          }
          return "";
        };

        const mapStandardRole = (raw: string): string => {
          if (!raw) return "TELECALLER";
          const clean = String(raw).trim().toLowerCase();
          if (clean.includes("underwrit") || clean.includes("credit")) return "CREDIT";
          if (clean === "manager" || clean.includes("branch manager") || clean === "bm") return "BRANCH_MANAGER";
          if (clean.includes("team leader") || clean === "tl" || clean.includes("lead")) return "TEAM_LEADER";
          if (clean.includes("collection manager") || clean.includes("collection_manager") || clean.includes("collection management")) return "COLLECTION_MANAGEMENT";
          if (clean.includes("collection") || clean.includes("recovery")) return "COLLECTION_TEAM";
          if (clean.includes("telecall") || clean.includes("onboard") || clean.includes("caller") || clean.includes("calling")) return "TELECALLER";
          if (clean.includes("sanction")) return "SANCTION";
          if (clean.includes("account") || clean.includes("operat") || clean.includes("disburs")) return "OPERATIONS";
          if (clean.includes("field")) return "FIELD_OFFICER";
          if (clean.includes("mis")) return "MIS";
          if (clean.includes("admin")) return "ADMIN";
          return clean.toUpperCase();
        };

        const parsed = data.map((r, idx) => {
          const empCode = String(
            findVal(r, ["employee code", "emp code", "staff id", "employee id", "member_code", "code"])
          ).trim();

          const name = String(
            findVal(r, ["full name", "name", "employee name", "staff name"])
          ).trim();

          // Extract and sanitize email flexibly (remove spaces from name/localpart)
          let rawEmail = String(
            findVal(r, ["official email", "email", "email address", "official_email", "mail"])
          ).trim().toLowerCase();

          if (rawEmail) {
            if (rawEmail.includes("@")) {
              const [localPart, ...domainParts] = rawEmail.split("@");
              const domainPart = domainParts.join("@").trim().replace(/\s+/g, "");
              const cleanLocal = localPart.trim().replace(/[^a-z0-9._-]/g, ".").replace(/\.+/g, ".").replace(/^\.|\.$/g, "");
              rawEmail = `${cleanLocal}@${domainPart}`;
            } else {
              rawEmail = rawEmail.replace(/[^a-z0-9._-]/g, ".") + "@friendlysalary.com";
            }
          } else if (name) {
            // Auto fallback: generate clean email from employee name if missing
            const cleanLocal = name.toLowerCase().replace(/[^a-z0-9._-]/g, ".").replace(/\.+/g, ".").replace(/^\.|\.$/g, "");
            rawEmail = `${cleanLocal}@friendlysalary.com`;
          }

          // Handle duplicate emails in spreadsheet by adding code/number suffix
          let finalEmail = rawEmail;
          if (finalEmail && seenEmails.has(finalEmail)) {
            const suffix = empCode ? empCode.toLowerCase().replace(/[^a-z0-9]/g, "") : String(idx + 1);
            const [localPart, domainPart] = finalEmail.split("@");
            finalEmail = `${localPart}.${suffix}@${domainPart || "friendlysalary.com"}`;
          }
          if (finalEmail) seenEmails.add(finalEmail);

          const phone = String(findVal(r, ["phone number", "phone", "mobile", "contact"])).trim();
          const rawRole = String(findVal(r, ["role", "department", "designation", "position", "profile", "post"])).trim();
          const role = mapStandardRole(rawRole);
          const branch = String(findVal(r, ["branch", "branch name", "branch code"])).trim();
          const tl = String(findVal(r, ["reproting manager", "reporting manager", "reporting to", "reporting", "reproting", "team leader", "team_leader", "tl", "tl name"], ["role", "designation", "department"])).trim();
          const password = String(findVal(r, ["password", "pass"]) || "FriendlySalary@2026").trim();
          const rawStatus = String(findVal(r, ["status"]) || "ACTIVE").trim().toUpperCase();
          const status = ["ACTIVE", "INACTIVE", "SUSPENDED"].includes(rawStatus) ? rawStatus : "ACTIVE";

          const hasValidEmail = Boolean(finalEmail && finalEmail.includes("@") && finalEmail.includes("."));
          const isValid = Boolean(name && hasValidEmail);
          const errorMsg = !name ? "Missing Name" : !hasValidEmail ? "Invalid Email" : "";

          const cleanRaw = {
            ...r,
            name,
            email: finalEmail,
            "Full Name": name,
            "Official Email": finalEmail,
            "Email": finalEmail,
            "Employee Code": empCode,
            "Phone Number": phone,
            phone,
            role,
            branch,
            "Team Leader": tl,
            "Reproting Manager": tl,
            "Reporting Manager": tl,
            tl,
            password,
            status
          };

          return {
            rowNum: idx + 1,
            empCode,
            name,
            email: finalEmail,
            phone,
            role,
            branch,
            tl,
            status,
            isValid,
            errorMsg,
            raw: cleanRaw
          };
        });

        setBulkRows(parsed);
        showToast(`📄 Parsed ${parsed.length} staff records from ${file.name}`);
      } catch (err: any) {
        console.error("Error reading spreadsheet:", err);
        setBulkError(`❌ Failed to parse spreadsheet: ${err.message}`);
        setBulkRows([]);
        showToast(`❌ Failed to parse spreadsheet: ${err.message}`);
      }
    };
    reader.readAsArrayBuffer(file);
  };

  // 3. Submit parsed rows to backend
  const handleBulkImportSubmit = async () => {
    if (bulkRows.length === 0) return;
    const validRows = bulkRows.filter(r => r.isValid).map(r => r.raw);
    if (validRows.length === 0) {
      showToast("❌ No valid rows to import. Please fix rows with missing name or email.");
      return;
    }

    setBulkImporting(true);
    const res = await staffService.bulkImportStaff(validRows);
    setBulkImporting(false);

    if (res.success && res.data) {
      setBulkResult(res.data);
      showToast(`🎉 Bulk import finished: ${res.data.created} added, ${res.data.updated} updated.`);
      await loadStaff();
    } else {
      showToast(`❌ Import failed: ${res.message || "Unknown error"}`);
    }
  };

  const getStaffMeta = (m: TeamMember & { panel: string }) => {
    const cleanRole = String(m.role || "").toUpperCase().trim();
    const cleanPanel = String(m.panel || "").toLowerCase().trim();
    const isAdmin = cleanRole === "ADMIN" || cleanRole === "SUPERADMIN" || cleanRole === "SUPER_ADMIN" || cleanPanel === "admin";
    const isBM = m.role === "BRANCH_MANAGER";
    const isRMTL = m.role === "TEAM_LEADER" || m.role === "TL" || m.role === "RM_TL" || m.role === "TELECALLER_TL";
    const isColTL = m.role === "COLLECTION_TEAM_LEADER" || m.role === "COLLECTION_TL";
    const isCreditTL = m.role === "CREDIT_TEAM_LEADER" || m.role === "CREDIT_TL";
    const isSanctionTL = m.role === "SANCTION_TEAM_LEADER" || m.role === "SANCTION_TL";
    const isTL = isRMTL || isColTL || isCreditTL || isSanctionTL || isTLRole(m.role || "");

    const badge = (() => {
      if (isAdmin) {
        let roleTitle = "👑 Super Administrator";
        if (m.name?.includes("Director")) roleTitle = "👑 Executive Director";
        else if (m.name?.includes("CEO")) roleTitle = "👑 Chief Executive Officer (CEO)";
        else if (m.name?.includes("HOD")) roleTitle = "👑 Head of Department (HOD)";
        return { label: roleTitle, bg: "#F5F3FF", color: "#6D28D9", border: "#DDD6FE", icon: "👑" };
      }
      if (isBM) return { label: "Branch Manager (BM)", bg: "#EDE9FE", color: "#6D28D9", border: "#DDD6FE", icon: "👑" };
      if (isRMTL) return { label: "RM / Telecaller TL", bg: "#DBEAFE", color: "#1D4ED8", border: "#BFDBFE", icon: "🛡️" };
      if (isColTL) return { label: "Collection TL", bg: "#FEF3C7", color: "#B45309", border: "#FDE68A", icon: "⚖️" };
      if (isCreditTL) return { label: "Credit Underwriting TL", bg: "#E0E7FF", color: "#4338CA", border: "#C7D2FE", icon: "🔍" };
      if (isSanctionTL) return { label: "Sanction TL", bg: "#FCE7F3", color: "#BE185D", border: "#FBCFE8", icon: "🏦" };
      if (isTL) return { label: "Team Leader (TL)", bg: "#DBEAFE", color: "#1D4ED8", border: "#BFDBFE", icon: "🛡️" };
      return { label: PLABEL[m.panel] || m.role || m.panel, bg: "#F1F5F9", color: "#334155", border: "#E2E8F0", icon: "" };
    })();

    const reportingTo = isAdmin
      ? "Apex Board"
      : isBM
        ? "Branch Head"
        : isTL
          ? (m.branch_manager_name || "—")
          : (m.team_leader_name && m.team_leader_name !== "—"
              ? m.team_leader_name
              : (m.branch_manager_name ? `${m.branch_manager_name} (BM Direct)` : "—"));

    return { isAdmin, isBM, isRMTL, isColTL, isCreditTL, isSanctionTL, isTL, badge, reportingTo };
  };

  const handleDownloadStaffExcel = () => {
    if (filtered.length === 0) {
      showToast("❌ No staff records match the current filters to download.");
      return;
    }

    const cleanPhone = (raw?: string | null) => {
      const s = String(raw || "").trim();
      if (!s || s === "—") return "";
      return s.replace(/^\+91[\s-]*/, "").replace(/^91(?=[6-9]\d{9}$)/, "").trim();
    };

    const exportRows = filtered.map(m => {
      const { isAdmin, badge, reportingTo } = getStaffMeta(m);
      return {
        "Staff ID": m.id,
        "Staff Name": m.name,
        "Official Email": m.email || "",
        "Phone Number": cleanPhone(m.phone),
        "Role / Unit": badge.label.replace(/^[^\w(]+\s*/, "").trim(),
        "Raw Role": m.role || "",
        "Branch": isAdmin ? "Head Office (All Branches)" : (m.branch_name || "Unassigned"),
        "Branch Code": isAdmin ? "HO-01" : (m.branch_code || ""),
        "Reporting TL / BM": reportingTo,
        "Leads": isAdmin ? "All CRM" : (m.cases ?? 0),
        "Done": isAdmin ? "All" : (m.closed ?? 0),
        "Status": m.status || "Active",
        "Joined Date": m.joined || "",
        "Last Login": m.lastLogin || ""
      };
    });

    const ws = XLSX.utils.json_to_sheet(exportRows);
    ws["!cols"] = [
      { wch: 14 }, { wch: 26 }, { wch: 32 }, { wch: 15 },
      { wch: 26 }, { wch: 20 }, { wch: 26 }, { wch: 12 },
      { wch: 24 }, { wch: 10 }, { wch: 10 }, { wch: 12 },
      { wch: 16 }, { wch: 20 }
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Staff_Directory");
    const today = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `FriendlySalary_Staff_Directory_${today}.xlsx`);
    showToast(`📥 Downloaded ${exportRows.length} staff records to Excel.`);
  };

  const handleResetBulk = () => {
    setBulkFile(null);
    setBulkRows([]);
    setBulkError(null);
    setBulkResult(null);
  };

  return (
    <div className="page-container fade-in">
      {/* Toast Feedback */}
      {toastMsg && (
        <div
          style={{
            position: "fixed",
            bottom: 24,
            right: 24,
            background: "#0F172A",
            color: "#FFFFFF",
            padding: "10px 18px",
            borderRadius: 8,
            fontSize: "0.8125rem",
            fontWeight: 600,
            boxShadow: "0 10px 25px rgba(0,0,0,0.25)",
            zIndex: 9999,
            display: "flex",
            alignItems: "center",
            gap: 8,
            animation: "fadeIn 0.2s ease-out"
          }}
        >
          <span>✓</span>
          <span>{toastMsg}</span>
        </div>
      )}

      {/* KPI Stats */}
      <div className="kpi-grid-5" style={{ marginBottom: 16 }}>
        <KPI label="Total Personnel" value={loading && members.length === 0 ? "…" : String(members.length)} icon="👥" color="#0f766e" />
        <KPI label="Active Staff" value={loading && members.length === 0 ? "…" : String(members.filter(m => m.status === "Active").length)} icon="✅" color="#059669" />
        <div
          onClick={() => setPf(pf === "admin" ? "all" : "admin")}
          style={{
            cursor: "pointer",
            borderRadius: 12,
            transition: "all 0.15s ease",
            boxShadow: pf === "admin" ? "0 0 0 2px #7C3AED, 0 4px 12px rgba(124, 58, 237, 0.15)" : undefined,
            transform: pf === "admin" ? "translateY(-1px)" : undefined
          }}
          title="Click to view Administrators & Board only"
        >
          <KPI
            label="👑 Administrators"
            value={loading && members.length === 0 ? "…" : String(members.filter(m => m.role === "ADMIN" || m.role === "SUPERADMIN" || m.panel === "admin").length)}
            icon="👑"
            color="#7C3AED"
          />
        </div>
        <KPI label="Operating Branches" value={loading && branches.length === 0 ? "…" : String(branches.length)} icon="🏢" color="#2563EB" />
        <KPI
          label="Team Leaders & BMs"
          value={loading && members.length === 0 ? "…" : String(members.filter(m => m.role === "BRANCH_MANAGER" || isTLRole(m.role || "")).length)}
          icon="🛡️"
          color="#D97706"
        />
      </div>

      {/* Quick Role & Department Pill Bar */}
      <div
        style={{
          display: "flex",
          gap: 8,
          alignItems: "center",
          flexWrap: "wrap",
          marginBottom: 14,
          padding: "2px 2px"
        }}
      >
        <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.05em", marginRight: 4 }}>
          FILTER BY ROLE:
        </span>
        {[
          { key: "all", label: "All Staff", count: members.length, icon: "👥", color: "#0F766E" },
          {
            key: "admin",
            label: "👑 Administrators & Board",
            count: members.filter(m => m.role === "ADMIN" || m.role === "SUPERADMIN" || m.panel === "admin").length,
            icon: "👑",
            color: "#7C3AED",
            special: true
          },
          {
            key: "branch_manager",
            label: "Branch Managers (BM)",
            count: members.filter(m => m.role === "BRANCH_MANAGER").length,
            icon: "🏢",
            color: "#6D28D9"
          },
          {
            key: "team_leader",
            label: "Team Leaders (TL)",
            count: members.filter(m => isTLRole(m.role || "")).length,
            icon: "🛡️",
            color: "#2563EB"
          },
          {
            key: "telecaller",
            label: "Telecallers",
            count: members.filter(m => m.panel === "telecaller").length,
            icon: "📞",
            color: "#059669"
          },
          {
            key: "credit",
            label: "Credit Underwriting",
            count: members.filter(m => m.panel === "credit").length,
            icon: "🔍",
            color: "#4338CA"
          },
          {
            key: "sanction",
            label: "Sanction Team",
            count: members.filter(m => m.panel === "sanction").length,
            icon: "🏦",
            color: "#BE185D"
          },
          {
            key: "accountant",
            label: "Accounts & Disbursal",
            count: members.filter(m => m.panel === "accountant").length,
            icon: "💰",
            color: "#0D9488"
          },
          {
            key: "collection",
            label: "Collection Team",
            count: members.filter(m => m.panel === "collection" || m.panel === "collection_manager").length,
            icon: "⚖️",
            color: "#B45309"
          },
        ].map(pill => {
          const active = pf === pill.key;
          return (
            <button
              key={pill.key}
              type="button"
              onClick={() => setPf(pill.key)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "6px 13px",
                borderRadius: 20,
                fontSize: "0.78125rem",
                fontWeight: active ? 700 : 600,
                cursor: "pointer",
                transition: "all 0.15s ease",
                border: active ? `2px solid ${pill.color}` : "1px solid #E2E8F0",
                background: active ? (pill.special ? "#F5F3FF" : "#F0FDFA") : "#FFFFFF",
                color: active ? pill.color : "#475569",
                boxShadow: active ? `0 2px 8px ${pill.color}25` : "0 1px 2px rgba(0,0,0,0.04)"
              }}
            >
              <span>{pill.icon}</span>
              <span>{pill.label}</span>
              <span
                style={{
                  background: active ? pill.color : "#F1F5F9",
                  color: active ? "#FFFFFF" : "#64748B",
                  fontSize: "0.6875rem",
                  fontWeight: 700,
                  padding: "1px 6px",
                  borderRadius: 10,
                  marginLeft: 2
                }}
              >
                {pill.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Filter and Action Bar */}
      <div
        className="card"
        style={{
          padding: "12px 16px",
          marginBottom: 16,
          display: "flex",
          gap: 10,
          alignItems: "center",
          flexWrap: "wrap",
          background: "#FFFFFF",
        }}
      >
        <div style={{ position: "relative", flex: "1 1 220px", minWidth: 0 }}>
          <span style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "#94A3B8", fontSize: "0.85rem" }}>🔍</span>
          <input
            className="input"
            style={{ paddingLeft: 30 }}
            placeholder="Search by name, ID, email, branch…"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>

        {/* Filter by Branch */}
        <select
          className="select"
          style={{ width: "auto", minWidth: 160, flex: "1 1 160px" }}
          value={branchFilter}
          onChange={e => setBranchFilter(e.target.value)}
        >
          <option value="all">All Branches ({branches.length} Units)</option>
          {branches.map(b => (
            <option key={b.id} value={b.id}>
              {b.name} [{b.code}]
            </option>
          ))}
        </select>

        {/* Filter by Role / Panel */}
        <select
          className="select"
          style={{ width: "auto", minWidth: 150, flex: "1 1 150px" }}
          value={pf}
          onChange={e => setPf(e.target.value)}
        >
          <option value="all">All Roles & Units</option>
          {PANELS.map(p => (
            <option key={p} value={p}>
              {PLABEL[p]}
            </option>
          ))}
        </select>

        <button
          type="button"
          className="btn btn-md"
          style={{
            padding: "8px 14px",
            background: "#F8FAFC",
            border: "1px solid #CBD5E1",
            borderRadius: 8,
            cursor: "pointer",
            fontWeight: 600,
            color: "#475569",
            display: "inline-flex",
            alignItems: "center",
            gap: 6
          }}
          onClick={() => loadStaff()}
          disabled={loading}
          title="Reload Staff Data"
        >
          <span style={{ display: "inline-block", transform: loading ? "rotate(180deg)" : "none", transition: "transform 0.5s ease" }}>🔄</span>
          <span>{loading ? "Refreshing..." : "Refresh"}</span>
        </button>

        <button
          className="btn btn-primary btn-md"
          style={{ padding: "8px 16px" }}
          onClick={() => {
            setCreateModal(true);
            if (branches.length > 0 && !form.branch_id) {
              handleBranchSelectInModal(String(branches[0].id));
            }
          }}
        >
          ＋ Add New Staff
        </button>

        <button
          type="button"
          className="btn btn-md"
          style={{
            padding: "8px 16px",
            background: "linear-gradient(135deg, #0d9488 0%, #059669 100%)",
            color: "#FFFFFF",
            fontWeight: 700,
            border: "none",
            borderRadius: 8,
            boxShadow: "0 2px 6px rgba(13, 148, 136, 0.3)",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: 6
          }}
          onClick={() => {
            handleResetBulk();
            setBulkModal(true);
          }}
        >
          <span>📊</span>
          <span>Bulk Upload Staff (Excel / CSV)</span>
        </button>

        <button
          type="button"
          className="btn btn-md"
          disabled={loading || filtered.length === 0}
          title={filtered.length === 0 ? "No staff records to download" : `Download ${filtered.length} staff records as Excel`}
          style={{
            padding: "8px 16px",
            background: filtered.length === 0 ? "#E2E8F0" : "linear-gradient(135deg, #2563EB 0%, #1D4ED8 100%)",
            color: filtered.length === 0 ? "#64748B" : "#FFFFFF",
            fontWeight: 700,
            border: "none",
            borderRadius: 8,
            boxShadow: filtered.length === 0 ? "none" : "0 2px 6px rgba(37, 99, 235, 0.3)",
            cursor: loading || filtered.length === 0 ? "not-allowed" : "pointer",
            display: "inline-flex",
            alignItems: "center",
            gap: 6
          }}
          onClick={handleDownloadStaffExcel}
        >
          <span>📥</span>
          <span>Download Excel ({filtered.length})</span>
        </button>

        <a
          href="./staff_logins"
          style={{
            padding: "8px 16px",
            background: "linear-gradient(135deg, #0284c7 0%, #0369a1 100%)",
            color: "#FFFFFF",
            fontWeight: 700,
            border: "none",
            borderRadius: 8,
            boxShadow: "0 2px 6px rgba(2, 132, 199, 0.3)",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: 6,
            textDecoration: "none",
            fontSize: "0.8125rem"
          }}
        >
          <span>🌐</span>
          <span>Staff Login & IP Activity</span>
        </a>
      </div>

      {/* Employee Master Table */}
      <div className="card" style={{ overflow: "hidden" }}>
        <div className="table-responsive">
          <table className="admin-table">
            <thead>
              <tr>
                <th style={{ width: 100 }}>Staff ID</th>
                <th style={{ width: 150 }}>Staff Name</th>
                <th style={{ width: 130 }}>Branch</th>
                <th style={{ width: 120 }}>Role / Unit</th>
                <th style={{ width: 140 }}>Reporting TL / BM</th>
                <th style={{ minWidth: 180 }}>Email & Phone</th>
                <th style={{ width: 85, textAlign: "center" }}>Leads</th>
                <th style={{ width: 85, textAlign: "center" }}>Done</th>
                <th style={{ width: 85 }}>Status</th>
                <th style={{ textAlign: "right", minWidth: 230, paddingRight: 16 }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && members.length === 0 ? (
                <tr>
                  <td colSpan={10} style={{ textAlign: "center", padding: "48px 16px" }}>
                    <div style={{ display: "inline-flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
                      <div style={{ width: 26, height: 26, border: "3px solid #E2E8F0", borderTopColor: "#0D9488", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />
                      <div style={{ fontSize: "0.85rem", fontWeight: 600, color: "#64748B" }}>
                        ⚡ Loading staff directory & live telemetry…
                      </div>
                    </div>
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={10} style={{ textAlign: "center", padding: "48px 16px" }}>
                    <div style={{ display: "inline-flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
                      <span style={{ fontSize: "1.75rem" }}>🔍</span>
                      <div style={{ fontSize: "0.92rem", fontWeight: 700, color: "#1E293B" }}>
                        No Staff Members Found
                      </div>
                      <div style={{ fontSize: "0.78rem", color: "#64748B" }}>
                        {search ? `No personnel records match "${search}".` : "No staff members in this role or filter."}
                      </div>
                      {(search || pf !== "all" || branchFilter !== "all") && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          style={{ marginTop: 6, color: "#0D9488", fontWeight: 700, background: "#F0FDFA", border: "1px solid #99F6E4" }}
                          onClick={() => {
                            setSearch("");
                            setPf("all");
                            setBranchFilter("all");
                          }}
                        >
                          ✕ Clear Filters
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                filtered.map(m => {
                  const { isAdmin, isBM, isColTL, isCreditTL, isTL, badge } = getStaffMeta(m);
                  return (
                    <tr key={m.id} style={{ background: isAdmin ? "linear-gradient(90deg, #FAF5FF 0%, #FFFFFF 100%)" : undefined }}>
                      <td>
                        <span
                          className="mono"
                          style={{
                            fontSize: "0.72rem",
                            fontWeight: 700,
                            color: isAdmin ? "#6D28D9" : isBM ? "#7C3AED" : isColTL ? "#B45309" : isTL ? "#2563EB" : "#0f766e",
                            background: isAdmin ? "#F5F3FF" : isBM ? "#F5F3FF" : isColTL ? "#FFFBEB" : isTL ? "#EFF6FF" : "#f0fdfa",
                            padding: "3px 6px",
                            borderRadius: 6,
                            border: isAdmin ? "1px solid #DDD6FE" : isBM ? "1px solid #DDD6FE" : isColTL ? "1px solid #FDE68A" : isTL ? "1px solid #BFDBFE" : "1px solid #99f6e4",
                            whiteSpace: "nowrap"
                          }}
                        >
                          {m.id}
                        </span>
                      </td>
                      <td>
                        <div style={{ fontWeight: 700, color: isAdmin ? "#4C1D95" : "#0F172A", whiteSpace: "nowrap" }}>
                          {badge.icon && `${badge.icon} `}
                          {m.name}
                        </div>
                        <div style={{ fontSize: "0.6875rem", color: isAdmin ? "#7C3AED" : "#94A3B8", whiteSpace: "nowrap", fontWeight: isAdmin ? 600 : 400 }}>
                          {isAdmin ? "Apex Leadership" : `Joined: ${m.joined}`}
                        </div>
                      </td>
                      <td>
                        {isAdmin ? (
                          <div>
                            <div style={{ fontWeight: 700, fontSize: "0.78rem", color: "#5B21B6", whiteSpace: "nowrap" }}>
                              Head Office (All Branches)
                            </div>
                            <span
                              className="mono"
                              style={{
                                fontSize: "0.6875rem",
                                fontWeight: 700,
                                color: "#6D28D9",
                                background: "#F5F3FF",
                                padding: "1px 5px",
                                borderRadius: 4,
                                border: "1px solid #DDD6FE"
                              }}
                            >
                              HO-01
                            </span>
                          </div>
                        ) : m.branch_name ? (
                          <div>
                            <div style={{ fontWeight: 700, fontSize: "0.78rem", color: "#0F172A", whiteSpace: "nowrap" }}>
                              {m.branch_name}
                            </div>
                            <span
                              className="mono"
                              style={{
                                fontSize: "0.6875rem",
                                fontWeight: 700,
                                color: "#0F766E",
                                background: "#F0FDFA",
                                padding: "1px 5px",
                                borderRadius: 4
                              }}
                            >
                              {m.branch_code || "—"}
                            </span>
                          </div>
                        ) : (
                          <span style={{ fontSize: "0.72rem", color: "#94A3B8" }}>Unassigned</span>
                        )}
                      </td>
                      <td>
                        <span
                          style={{
                            fontSize: "0.72rem",
                            fontWeight: 700,
                            color: badge.color,
                            background: badge.bg,
                            border: `1px solid ${badge.border}`,
                            padding: "3px 8px",
                            borderRadius: 5,
                            whiteSpace: "nowrap"
                          }}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td>
                        {isAdmin ? (
                          <div>
                            <div style={{ fontSize: "0.72rem", color: "#6D28D9", fontWeight: 600 }}>Governing Body:</div>
                            <div style={{ fontSize: "0.78rem", fontWeight: 700, color: "#4C1D95" }}>
                              Apex Board
                            </div>
                            <span style={{ fontSize: "0.6875rem", color: "#7C3AED", fontWeight: 600 }}>
                              Super Admin Access
                            </span>
                          </div>
                        ) : isBM ? (
                          <span style={{ fontSize: "0.72rem", fontWeight: 700, color: "#7C3AED" }}>
                            Branch Head
                          </span>
                        ) : isTL ? (
                          <div>
                            <div style={{ fontSize: "0.72rem", color: "#64748B" }}>BM:</div>
                            <div style={{ fontSize: "0.78rem", fontWeight: 700, color: "#0F172A" }}>
                              {m.branch_manager_name || "—"}
                            </div>
                            <span style={{ fontSize: "0.6875rem", color: isColTL ? "#B45309" : isCreditTL ? "#4338CA" : "#1D4ED8", fontWeight: 600 }}>
                              {isColTL ? "Collection Track" : isCreditTL ? "Credit Track" : "RM Calling Track"}
                            </span>
                          </div>
                        ) : (
                          <div>
                            <div style={{ fontSize: "0.72rem", color: "#64748B" }}>TL:</div>
                            <div style={{ fontSize: "0.78rem", fontWeight: 700, color: "#2563EB" }}>
                              {m.team_leader_name && m.team_leader_name !== "—" ? m.team_leader_name : (m.branch_manager_name ? `${m.branch_manager_name} (BM Direct)` : "—")}
                            </div>
                          </div>
                        )}
                      </td>
                      <td>
                        <div style={{ fontSize: "0.78125rem", color: "#1E293B", wordBreak: "break-all" }}>{m.email}</div>
                        <div className="mono" style={{ fontSize: "0.7rem", color: "#64748B", whiteSpace: "nowrap" }}>
                          📞 {m.phone}
                        </div>
                      </td>
                      <td style={{ textAlign: "center", fontWeight: 700 }} className="mono">
                        {isAdmin ? (
                          <span style={{ fontSize: "0.72rem", color: "#7C3AED", background: "#F5F3FF", border: "1px solid #DDD6FE", padding: "2px 6px", borderRadius: 4 }}>
                            All CRM
                          </span>
                        ) : (
                          m.cases
                        )}
                      </td>
                      <td style={{ textAlign: "center", fontWeight: 700, color: "#059669" }} className="mono">
                        {isAdmin ? (
                          <span style={{ fontSize: "0.72rem", color: "#7C3AED", background: "#F5F3FF", border: "1px solid #DDD6FE", padding: "2px 6px", borderRadius: 4 }}>
                            All
                          </span>
                        ) : (
                          m.closed
                        )}
                      </td>
                      <td>
                        <Bdg t={m.status} />
                      </td>
                      <td style={{ textAlign: "right", paddingRight: 16 }}>
                        <div style={{ display: "inline-flex", gap: 5, justifyContent: "flex-end", alignItems: "center", whiteSpace: "nowrap" }}>
                          {m.status === "Active" ? (
                            <button
                              className="btn btn-ghost btn-xs"
                              style={{ color: "#D97706", fontWeight: 600, background: "#FFFBEB", border: "1px solid #FDE68A" }}
                              onClick={() => toggle(m, "Locked")}
                              title="Block Staff Access"
                            >
                              🔒 Block
                            </button>
                          ) : (
                            <button
                              className="btn btn-ghost btn-xs"
                              style={{ color: "#059669", fontWeight: 600, background: "#ECFDF5", border: "1px solid #A7F3D0" }}
                              onClick={() => toggle(m, "Active")}
                              title="Unblock Staff"
                            >
                              ✓ Unblock
                            </button>
                          )}
                          <button
                            className="btn btn-ghost btn-xs"
                            style={{ color: "#0f766e", fontWeight: 600, background: "#f0fdfa", border: "1px solid #99f6e4" }}
                            onClick={() => handleOpenEdit(m)}
                            title="Edit Staff Profile"
                          >
                            ✏️ Edit
                          </button>
                          <button
                            className="btn btn-ghost btn-xs"
                            style={{
                              color: "#475569",
                              fontWeight: 600,
                              background: "#F8FAFC",
                              border: "1px solid #E2E8F0"
                            }}
                            onClick={() => handleOpenResetPass(m)}
                            title="Change Login Password"
                          >
                            🔑 Pass
                          </button>
                          {((m as any).dbId === 1 || m.id === "EMP-ADM01" || m.name?.includes("Super Administrator")) ? (
                            <span
                              style={{
                                fontSize: "0.7rem",
                                fontWeight: 700,
                                color: "#6D28D9",
                                background: "#F5F3FF",
                                border: "1px solid #DDD6FE",
                                padding: "4px 8px",
                                borderRadius: 6
                              }}
                              title="Master Super Admin account is permanently protected"
                            >
                              🛡️ Root Admin
                            </span>
                          ) : (
                            <button
                              className="btn btn-ghost btn-xs"
                              style={{
                                color: "#DC2626",
                                fontWeight: 600,
                                background: "#FEF2F2",
                                border: "1px solid #FECACA",
                              }}
                              onClick={() => setDeleteM(m)}
                              title="Delete Staff Member"
                            >
                              🗑️ Delete
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Provision Modal with Strict Hierarchical Assignment */}
      {createModal && (
        <Modal title="Provision New Personnel (Branch Hierarchy)" onClose={() => setCreateModal(false)} w="520px">
          <form onSubmit={handleCreate} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div className="form-group">
              <label className="form-label">Full Name *</label>
              <input
                className="input"
                required
                value={form.name}
                onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                placeholder="e.g. Ramesh Kumar"
              />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div className="form-group">
                <label className="form-label">Email Address *</label>
                <input
                  className="input"
                  type="email"
                  required
                  value={form.email}
                  onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                  placeholder="ramesh@friendlysalary.com"
                />
              </div>

              <div className="form-group">
                <label className="form-label">Phone Number *</label>
                <input
                  className="input"
                  type="tel"
                  required
                  value={form.phone}
                  onChange={e => setForm(f => ({ ...f, phone: e.target.value }))}
                  placeholder="9876543210"
                />
              </div>
            </div>

            {/* Role Selection */}
            <div className="form-group">
              <label className="form-label">Select Role / Position *</label>
              <select
                className="select"
                value={form.role}
                onChange={e => handleRoleSelectInModal(e.target.value)}
              >
                {ROLE_OPTIONS.map(opt => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* When Team Leader Role is selected: Dedicated Department / Track Switcher */}
            {isSelectedRoleTL && (
              <div style={{ background: "#F0FDF4", border: "1px solid #BBF7D0", borderRadius: 8, padding: "10px 12px" }}>
                <label className="form-label" style={{ fontWeight: 700, color: "#166534", marginBottom: 6 }}>
                  🛡️ Team Leader Department / Specialty *
                </label>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  <button
                    type="button"
                    className={`btn btn-sm ${form.role === "TEAM_LEADER" ? "btn-primary" : "btn-ghost"}`}
                    style={{
                      justifyContent: "flex-start",
                      fontSize: "0.78rem",
                      padding: "8px 10px",
                      textAlign: "left",
                      borderRadius: 6,
                      background: form.role === "TEAM_LEADER" ? "#16A34A" : "#FFFFFF",
                      color: form.role === "TEAM_LEADER" ? "#FFFFFF" : "#166534",
                      border: "1px solid #86EFAC"
                    }}
                    onClick={() => setForm(f => ({ ...f, role: "TEAM_LEADER" }))}
                  >
                    📞 RM / Telecaller TL
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${form.role === "COLLECTION_TEAM_LEADER" ? "btn-primary" : "btn-ghost"}`}
                    style={{
                      justifyContent: "flex-start",
                      fontSize: "0.78rem",
                      padding: "8px 10px",
                      textAlign: "left",
                      borderRadius: 6,
                      background: form.role === "COLLECTION_TEAM_LEADER" ? "#D97706" : "#FFFFFF",
                      color: form.role === "COLLECTION_TEAM_LEADER" ? "#FFFFFF" : "#92400E",
                      border: "1px solid #FCD34D"
                    }}
                    onClick={() => setForm(f => ({ ...f, role: "COLLECTION_TEAM_LEADER" }))}
                  >
                    ⚖️ Collection TL
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${form.role === "CREDIT_TEAM_LEADER" ? "btn-primary" : "btn-ghost"}`}
                    style={{
                      justifyContent: "flex-start",
                      fontSize: "0.78rem",
                      padding: "8px 10px",
                      textAlign: "left",
                      borderRadius: 6,
                      gridColumn: "span 2",
                      background: form.role === "CREDIT_TEAM_LEADER" ? "#4F46E5" : "#FFFFFF",
                      color: form.role === "CREDIT_TEAM_LEADER" ? "#FFFFFF" : "#3730A3",
                      border: "1px solid #C7D2FE"
                    }}
                    onClick={() => setForm(f => ({ ...f, role: "CREDIT_TEAM_LEADER" }))}
                  >
                    🔍 Credit Underwriting TL
                  </button>
                </div>
                <div style={{ fontSize: "0.74rem", color: "#15803D", marginTop: 6, fontWeight: 500 }}>
                  {form.role === "TEAM_LEADER" && "✅ RM/Telecaller TL oversees relationship managers and lead sourcing desk."}
                  {form.role === "COLLECTION_TEAM_LEADER" && "✅ Collection TL oversees collection executives, field recovery, and overdue recovery."}
                  {form.role === "CREDIT_TEAM_LEADER" && "✅ Credit TL oversees credit analysts, underwriting verification, and CAM assessments."}
                </div>
              </div>
            )}

            {/* Step 1: Branch Selection */}
            {isSelectedRoleAdmin ? (
              <div
                style={{
                  background: "#F8FAFC",
                  border: "1px dashed #CBD5E1",
                  borderRadius: 8,
                  padding: "10px 14px",
                  fontSize: "0.82rem",
                  color: "#475569"
                }}
              >
                🏢 <strong>Head Office / Central Administration:</strong> System Administrators have global access across all branches and are not bound to a single branch.
              </div>
            ) : isCentralRole ? (
              <div className="form-group">
                <label className="form-label">
                  Step 1: Select Operating Branch (Optional - Head Office / Central Access)
                </label>
                <select
                  className="select"
                  value={form.branch_id}
                  onChange={e => handleBranchSelectInModal(e.target.value)}
                >
                  <option value="">🏢 Head Office / Central Access (All Branches)</option>
                  {branches.map(b => (
                    <option key={b.id} value={b.id}>
                      {b.name} [{b.code}] — {b.city} (Manager: {b.manager_name || "None"})
                    </option>
                  ))}
                </select>
                <div style={{ fontSize: "0.78rem", color: "#64748B", marginTop: 4 }}>
                  💡 Central HO Access: Leave unselected for company-wide MIS / Central access across all branches, or select a branch if this officer is branch-dedicated.
                </div>
              </div>
            ) : (
              <div className="form-group">
                <label className="form-label">
                  Step 1: Select Operating Branch *
                </label>
                <select
                  className="select"
                  required
                  value={form.branch_id}
                  onChange={e => handleBranchSelectInModal(e.target.value)}
                >
                  <option value="">-- Choose Branch --</option>
                  {branches.map(b => (
                    <option key={b.id} value={b.id}>
                      {b.name} [{b.code}] — {b.city} (Manager: {b.manager_name || "None"})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Step 2: Team Leader Selection for Staff */}
            {isStaffRole && form.branch_id && (
              <div className="form-group">
                <label className="form-label">
                  Step 2: Assign Reporting Team Leader / Manager
                </label>
                {loadingTLs ? (
                  <div style={{ fontSize: "0.78rem", color: "#64748B", padding: "6px 0" }}>
                    Loading Team Leaders for this branch…
                  </div>
                ) : branchTLs.length === 0 ? (
                  <div
                    style={{
                      background: "#EFF6FF",
                      border: "1px solid #BFDBFE",
                      borderRadius: 6,
                      padding: "8px 12px",
                      fontSize: "0.78rem",
                      color: "#1E40AF"
                    }}
                  >
                    ℹ️ No Team Leader in this branch yet. This staff member will automatically report directly to the <strong>Branch Manager</strong>.
                  </div>
                ) : (
                  <select
                    className="select"
                    value={form.team_leader_id}
                    onChange={e => setForm(f => ({ ...f, team_leader_id: e.target.value }))}
                  >
                    <option value="">-- Direct to Branch Manager (or select TL below) --</option>
                    {branchTLs.map(tl => {
                      const isColTL = tl.role === "COLLECTION_TEAM_LEADER" || tl.role === "COLLECTION_MANAGEMENT" || tl.role === "COLLECTION_MANAGER";
                      const isCreditTL = tl.role === "CREDIT_TEAM_LEADER";
                      const tlTag = isColTL ? "⚖️ [Collection TL]" : isCreditTL ? "🔍 [Credit TL]" : "🛡️ [RM/Telecaller TL]";
                      return (
                        <option key={tl.id} value={tl.id}>
                          {tlTag} {tl.name} ({tl.team_member_count !== undefined ? `${tl.team_member_count} staff` : "Active"})
                        </option>
                      );
                    })}
                  </select>
                )}
              </div>
            )}

            {/* Informative Note for Collection Manager */}
            {isSelectedRoleCM && (
              <div
                style={{
                  background: "#FEF3C7",
                  border: "1px solid #FCD34D",
                  borderRadius: 6,
                  padding: "8px 12px",
                  fontSize: "0.78rem",
                  color: "#92400E"
                }}
              >
                💼 <strong>Collection Manager Authority:</strong> This manager leads the collection and recovery desk for the selected branch, reporting directly to the Branch Manager.
              </div>
            )}

            {/* Informative Note for BM */}
            {isSelectedRoleBM && (
              <div
                style={{
                  background: "#F5F3FF",
                  border: "1px solid #DDD6FE",
                  borderRadius: 6,
                  padding: "8px 12px",
                  fontSize: "0.78rem",
                  color: "#6D28D9"
                }}
              >
                👑 <strong>Branch Manager Authority:</strong> This user will be designated as the Branch Manager for the selected branch. All TLs and staff in this branch will operate under this BM.
              </div>
            )}

            {/* Informative Note for TL */}
            {isSelectedRoleTL && (
              <div
                style={{
                  background: form.role === "COLLECTION_TEAM_LEADER" ? "#FEF3C7" : form.role === "CREDIT_TEAM_LEADER" ? "#EEF2FF" : "#EFF6FF",
                  border: `1px solid ${form.role === "COLLECTION_TEAM_LEADER" ? "#FCD34D" : form.role === "CREDIT_TEAM_LEADER" ? "#C7D2FE" : "#BFDBFE"}`,
                  borderRadius: 6,
                  padding: "8px 12px",
                  fontSize: "0.78rem",
                  color: form.role === "COLLECTION_TEAM_LEADER" ? "#92400E" : form.role === "CREDIT_TEAM_LEADER" ? "#3730A3" : "#1E40AF"
                }}
              >
                {form.role === "COLLECTION_TEAM_LEADER" && (
                  <>⚖️ <strong>Collection Team Leader Hierarchy:</strong> This TL will report to the Branch Manager and lead the Collection and Recovery team for this branch.</>
                )}
                {form.role === "CREDIT_TEAM_LEADER" && (
                  <>🔍 <strong>Credit Team Leader Hierarchy:</strong> This TL will report to the Branch Manager and lead the Credit Underwriting and Verification team for this branch.</>
                )}
                {form.role === "TEAM_LEADER" && (
                  <>🛡️ <strong>Telecaller / RM Team Leader Hierarchy:</strong> This TL will report to the Branch Manager and lead Relationship Managers and Calling executives for this branch.</>
                )}
              </div>
            )}

            <div className="form-group">
              <label className="form-label">Initial Login Password *</label>
              <input
                className="input mono"
                required
                value={form.password}
                onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                placeholder="e.g. FriendlySalary@2026"
              />
              <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginTop: 4 }}>
                <span style={{ fontSize: "0.72rem", color: "#64748B" }}>Presets:</span>
                {[`FriendlySalary@${new Date().getFullYear()}`, "Admin@123", "Pass@123456"].map(p => (
                  <button
                    key={p}
                    type="button"
                    className="btn btn-ghost btn-xs mono"
                    style={{ padding: "1px 6px", fontSize: "0.6875rem" }}
                    onClick={() => setForm(f => ({ ...f, password: p }))}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 8 }}>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setCreateModal(false)}>
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={loading}
              >
                {loading ? "Creating…" : "Save Personnel"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Edit Profile & Role Switch Modal */}
      {editM && (
        <Modal title={`Edit Staff Details — ${editM.name}`} onClose={() => setEditM(null)} w="520px">
          <form onSubmit={handleSaveEdit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div className="form-group">
              <label className="form-label">Full Name *</label>
              <input
                className="input"
                required
                value={editForm.name}
                onChange={e => setEditForm(f => ({ ...f, name: e.target.value }))}
                placeholder="Official Name"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Email Address *</label>
              <input
                className="input"
                type="email"
                required
                value={editForm.email}
                onChange={e => setEditForm(f => ({ ...f, email: e.target.value }))}
                placeholder="Official Email"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Phone Number</label>
              <input
                className="input"
                value={editForm.phone}
                onChange={e => setEditForm(f => ({ ...f, phone: e.target.value }))}
                placeholder="Phone Number"
              />
            </div>

            {/* Role Switch Option */}
            <div className="form-group">
              <label className="form-label" style={{ fontWeight: 700, color: "#0F172A" }}>
                Switch Assigned Role / Position *
              </label>
              <select
                className="select"
                required
                value={editForm.role}
                onChange={e => setEditForm(f => ({ ...f, role: e.target.value }))}
              >
                {ROLE_OPTIONS.map(opt => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* When editing a Team Leader: Dedicated Department / Track Switcher */}
            {isTLRole(editForm.role) && (
              <div style={{ background: "#F0FDF4", border: "1px solid #BBF7D0", borderRadius: 8, padding: "10px 12px" }}>
                <label className="form-label" style={{ fontWeight: 700, color: "#166534", marginBottom: 6 }}>
                  🛡️ Team Leader Department / Specialty *
                </label>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  <button
                    type="button"
                    className={`btn btn-sm ${editForm.role === "TEAM_LEADER" ? "btn-primary" : "btn-ghost"}`}
                    style={{
                      justifyContent: "flex-start",
                      fontSize: "0.78rem",
                      padding: "8px 10px",
                      textAlign: "left",
                      borderRadius: 6,
                      background: editForm.role === "TEAM_LEADER" ? "#16A34A" : "#FFFFFF",
                      color: editForm.role === "TEAM_LEADER" ? "#FFFFFF" : "#166534",
                      border: "1px solid #86EFAC"
                    }}
                    onClick={() => setEditForm(f => ({ ...f, role: "TEAM_LEADER" }))}
                  >
                    📞 RM / Telecaller TL
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${editForm.role === "COLLECTION_TEAM_LEADER" ? "btn-primary" : "btn-ghost"}`}
                    style={{
                      justifyContent: "flex-start",
                      fontSize: "0.78rem",
                      padding: "8px 10px",
                      textAlign: "left",
                      borderRadius: 6,
                      background: editForm.role === "COLLECTION_TEAM_LEADER" ? "#D97706" : "#FFFFFF",
                      color: editForm.role === "COLLECTION_TEAM_LEADER" ? "#FFFFFF" : "#92400E",
                      border: "1px solid #FCD34D"
                    }}
                    onClick={() => setEditForm(f => ({ ...f, role: "COLLECTION_TEAM_LEADER" }))}
                  >
                    ⚖️ Collection TL
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${editForm.role === "CREDIT_TEAM_LEADER" ? "btn-primary" : "btn-ghost"}`}
                    style={{
                      justifyContent: "flex-start",
                      fontSize: "0.78rem",
                      padding: "8px 10px",
                      textAlign: "left",
                      borderRadius: 6,
                      gridColumn: "span 2",
                      background: editForm.role === "CREDIT_TEAM_LEADER" ? "#4F46E5" : "#FFFFFF",
                      color: editForm.role === "CREDIT_TEAM_LEADER" ? "#FFFFFF" : "#3730A3",
                      border: "1px solid #C7D2FE"
                    }}
                    onClick={() => setEditForm(f => ({ ...f, role: "CREDIT_TEAM_LEADER" }))}
                  >
                    🔍 Credit Underwriting TL
                  </button>
                </div>
                <div style={{ fontSize: "0.74rem", color: "#15803D", marginTop: 6, fontWeight: 500 }}>
                  {editForm.role === "TEAM_LEADER" && "✅ RM/Telecaller TL oversees relationship managers and lead sourcing desk."}
                  {editForm.role === "COLLECTION_TEAM_LEADER" && "✅ Collection TL oversees collection executives, field recovery, and overdue recovery."}
                  {editForm.role === "CREDIT_TEAM_LEADER" && "✅ Credit TL oversees credit analysts, underwriting verification, and CAM assessments."}
                </div>
              </div>
            )}

            {/* Operating Branch Dropdown */}
            <div className="form-group">
              <label className="form-label">Operating Branch</label>
              <select
                className="select"
                value={editForm.branch_id}
                onChange={e => handleEditBranchSelect(e.target.value)}
              >
                <option value="">🌐 Head Office / Central (No Branch)</option>
                {branches.map(b => (
                  <option key={b.id} value={b.id}>
                    🏢 {b.name} [{b.code}]
                  </option>
                ))}
              </select>
            </div>

            {/* Reporting TL / BM Dropdown (if not BM and not TL) */}
            {editForm.role !== "BRANCH_MANAGER" && !isTLRole(editForm.role) && editForm.branch_id && (
              <div className="form-group">
                <label className="form-label">Reporting Team Leader / Manager</label>
                {loadingEditTLs ? (
                  <div style={{ fontSize: "0.78rem", color: "#64748B", padding: "4px 0" }}>Loading branch TLs…</div>
                ) : (
                  <select
                    className="select"
                    value={editForm.team_leader_id}
                    onChange={e => setEditForm(f => ({ ...f, team_leader_id: e.target.value }))}
                  >
                    <option value="">-- Direct Report to Branch Manager --</option>
                    {editBranchTLs.map(tl => {
                      const isColTL = tl.role === "COLLECTION_TEAM_LEADER" || tl.role === "COLLECTION_MANAGEMENT" || tl.role === "COLLECTION_MANAGER";
                      const isCreditTL = tl.role === "CREDIT_TEAM_LEADER";
                      const tlTag = isColTL ? "⚖️ [Collection TL]" : isCreditTL ? "🔍 [Credit TL]" : "🛡️ [RM/Telecaller TL]";
                      return (
                        <option key={tl.id} value={tl.id}>
                          {tlTag} {tl.name} ({tl.team_member_count !== undefined ? `${tl.team_member_count} staff` : "Active"})
                        </option>
                      );
                    })}
                  </select>
                )}
              </div>
            )}

            {/* Status change hint */}
            <div style={{ fontSize: "0.75rem", color: "#64748B", background: "#F8FAFC", padding: "8px 12px", borderRadius: 6, border: "1px solid #E2E8F0" }}>
              💡 <strong>Instant Hierarchy Re-link:</strong> Updating role or branch will instantly update permissions and reporting lines across all portals.
            </div>

            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 8 }}>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditM(null)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={loading}>
                {loading ? "Saving…" : "Save Changes"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Reset Password Modal */}
      {resetPassM && (
        <Modal
          title={`Change Password — ${resetPassM.name}`}
          onClose={() => setResetPassM(null)}
          w="450px"
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <p style={{ color: "#475569", fontSize: "0.8125rem", margin: 0 }}>
              Enter a new login password for <strong>{resetPassM.name}</strong> ({resetPassM.email}).
            </p>

            <div className="form-group">
              <label className="form-label">New Password</label>
              <input
                className="input mono"
                type="text"
                value={newPass}
                onChange={e => setNewPass(e.target.value)}
                placeholder="e.g. FriendlySalary@2026"
                required
              />
            </div>

            <div style={{ display: "flex", gap: 5, alignItems: "center", flexWrap: "wrap" }}>
              <span style={{ fontSize: "0.72rem", color: "#64748B" }}>Presets:</span>
              {[`FriendlySalary@${new Date().getFullYear()}`, "Admin@123", "Pass@123456"].map(p => (
                <button
                  key={p}
                  type="button"
                  className="btn btn-ghost btn-xs mono"
                  style={{ padding: "1px 6px", fontSize: "0.6875rem" }}
                  onClick={() => setNewPass(p)}
                >
                  {p}
                </button>
              ))}
            </div>

            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 8 }}>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setResetPassM(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={loading || !newPass.trim()}
                onClick={handleConfirmResetPass}
              >
                {loading ? "Updating…" : "Save New Password"}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Delete Confirmation Modal */}
      {deleteM && (
        <Modal
          title={`Delete Staff Member — ${deleteM.name}`}
          onClose={() => !deleting && setDeleteM(null)}
          w="480px"
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div
              style={{
                background: "#FEF2F2",
                border: "1px solid #FECACA",
                borderRadius: 8,
                padding: "10px 14px",
                display: "flex",
                alignItems: "flex-start",
                gap: 10,
                color: "#991B1B",
                fontSize: "0.8125rem",
              }}
            >
              <span style={{ fontSize: "1.2rem" }}>⚠️</span>
              <div>
                <strong>Warning: Permanent Deletion</strong>
                <p style={{ margin: "2px 0 0", fontSize: "0.75rem", color: "#B91C1C", lineHeight: 1.4 }}>
                  This will permanently delete <strong>{deleteM.name}</strong> from the{" "}
                  <strong>{PLABEL[deleteM.panel] || deleteM.panel}</strong> team. Their login access
                  will be removed immediately.
                </p>
              </div>
            </div>

            <div
              style={{
                background: "#F8FAFC",
                border: "1px solid #E2E8F0",
                borderRadius: 8,
                padding: "10px 12px",
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 8,
                fontSize: "0.78rem",
              }}
            >
              <div>
                <span style={{ color: "#64748B" }}>Staff ID:</span>
                <div style={{ fontWeight: 800, color: "#0F172A", marginTop: 1 }}>{deleteM.id}</div>
              </div>
              <div>
                <span style={{ color: "#64748B" }}>Branch:</span>
                <div style={{ fontWeight: 800, color: "#0f766e", marginTop: 1 }}>
                  {deleteM.branch_name || "Unassigned"}
                </div>
              </div>
              <div>
                <span style={{ color: "#64748B" }}>Email Address:</span>
                <div style={{ fontWeight: 700, color: "#0F172A", marginTop: 1, wordBreak: "break-all" }}>
                  {deleteM.email}
                </div>
              </div>
              <div>
                <span style={{ color: "#64748B" }}>Phone Number:</span>
                <div style={{ fontWeight: 700, color: "#0F172A", marginTop: 1 }}>{deleteM.phone}</div>
              </div>
            </div>

            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 6 }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={deleting}
                onClick={() => setDeleteM(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-sm"
                disabled={deleting}
                onClick={handleConfirmDelete}
                style={{
                  background: "#DC2626",
                  color: "#FFFFFF",
                  fontWeight: 700,
                  border: "none",
                  boxShadow: "0 2px 6px rgba(220, 38, 38, 0.25)",
                  cursor: deleting ? "not-allowed" : "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: 5,
                }}
              >
                {deleting ? "Deleting…" : "🗑️ Yes, Delete Staff"}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Bulk Staff Onboarding Modal */}
      {bulkModal && (
        <Modal
          title="📥 Bulk Staff Roster Uploader (Excel / CSV)"
          onClose={() => !bulkImporting && setBulkModal(false)}
          w="880px"
          maxWidth={920}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {/* Guide & Template Header */}
            <div
              style={{
                background: "#F0FDF4",
                border: "1px solid #BBF7D0",
                borderRadius: 10,
                padding: "14px 18px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 16,
                flexWrap: "wrap",
              }}
            >
              <div>
                <div style={{ fontWeight: 800, color: "#166534", fontSize: "0.875rem" }}>
                  Onboard 300+ Staff Members Simultaneously
                </div>
                <div style={{ fontSize: "0.75rem", color: "#15803D", marginTop: 2 }}>
                  Upload Excel (.xlsx, .xls) or CSV with columns: <strong>Employee Code, Name, Email, Phone, Role, Branch, Team Leader</strong>.
                </div>
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                <a
                  href="/ID_Creation_Noida.xlsx"
                  download="ID Creation Noida (1) (1).xlsx"
                  className="btn btn-sm"
                  style={{
                    background: "#0284C7",
                    color: "#FFFFFF",
                    fontWeight: 700,
                    border: "none",
                    borderRadius: 6,
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "6px 12px",
                    fontSize: "0.75rem",
                    textDecoration: "none",
                    boxShadow: "0 1px 3px rgba(0,0,0,0.1)",
                  }}
                >
                  <span>📑</span>
                  <span>Download Noida 52 Staff Excel</span>
                </a>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={handleDownloadTemplate}
                  style={{
                    background: "#15803D",
                    color: "#FFFFFF",
                    fontWeight: 700,
                    border: "none",
                    borderRadius: 6,
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "6px 12px",
                    fontSize: "0.75rem",
                    cursor: "pointer",
                    boxShadow: "0 1px 3px rgba(0,0,0,0.1)",
                  }}
                >
                  <span>📥</span>
                  <span>Download Blank Template</span>
                </button>
              </div>
            </div>

            {/* File Selector */}
            {!bulkResult && (
              <div
                style={{
                  border: bulkError ? "2px dashed #EF4444" : "2px dashed #CBD5E1",
                  borderRadius: 12,
                  padding: "24px 20px",
                  textAlign: "center",
                  background: bulkError ? "#FEF2F2" : "#F8FAFC",
                  position: "relative",
                  cursor: "pointer",
                }}
              >
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onClick={(e) => { (e.target as HTMLInputElement).value = ''; }}
                  onChange={handleFileChange}
                  disabled={bulkImporting}
                  style={{
                    position: "absolute",
                    inset: 0,
                    width: "100%",
                    height: "100%",
                    opacity: 0,
                    cursor: "pointer",
                    zIndex: 10,
                  }}
                />
                <div style={{ fontSize: "2rem", marginBottom: 6 }}>📊</div>
                <div style={{ fontWeight: 700, color: "#1E293B", fontSize: "0.9375rem" }}>
                  {bulkFile ? bulkFile.name : "Choose or drag Excel (.xlsx, .xls) or CSV roster file here"}
                </div>
                <div style={{ fontSize: "0.75rem", color: bulkFile && bulkFile.size === 0 ? "#DC2626" : "#64748B", marginTop: 4 }}>
                  {bulkFile
                    ? bulkFile.size === 0
                      ? "⚠️ File size is 0.0 KB (Empty file). Please click to select the valid 12.9 KB file or download the template above."
                      : `File size: ${(bulkFile.size / 1024).toFixed(1)} KB — Click to select a different file`
                    : "Supports 300+ records in a single batch with auto-linking of branches and team leaders"}
                </div>
              </div>
            )}

            {/* Error Alert Box */}
            {bulkError && (
              <div
                style={{
                  background: "#FEF2F2",
                  border: "1px solid #FECACA",
                  borderRadius: 8,
                  padding: "12px 16px",
                  color: "#991B1B",
                  fontSize: "0.8125rem",
                  fontWeight: 600,
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 10,
                }}
              >
                <span style={{ fontSize: "1.2rem", lineHeight: 1 }}>⚠️</span>
                <div style={{ flex: 1 }}>
                  <div>{bulkError}</div>
                  <div style={{ marginTop: 6, fontSize: "0.75rem", color: "#B91C1C", fontWeight: 500 }}>
                    Tip: Agar aapki file 0 KB ho gayi hai, toh upar diye gaye <strong>Download Noida 52 Staff Excel</strong> button se file download karke yahan upload karein.
                  </div>
                </div>
              </div>
            )}

            {/* Parsed Summary & Verification Table */}
            {bulkRows.length > 0 && !bulkResult && (
              <div>
                {/* Stats Metrics */}
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(3, 1fr)",
                    gap: 12,
                    marginBottom: 12,
                  }}
                >
                  <div
                    style={{
                      background: "#F8FAFC",
                      border: "1px solid #E2E8F0",
                      borderRadius: 8,
                      padding: "10px 14px",
                    }}
                  >
                    <span style={{ fontSize: "0.6875rem", color: "#64748B", textTransform: "uppercase", fontWeight: 700 }}>
                      Total In Spreadsheet
                    </span>
                    <div style={{ fontSize: "1.25rem", fontWeight: 900, color: "#0F172A", marginTop: 2 }}>
                      {bulkRows.length}
                    </div>
                  </div>

                  <div
                    style={{
                      background: "#F0FDF4",
                      border: "1px solid #BBF7D0",
                      borderRadius: 8,
                      padding: "10px 14px",
                    }}
                  >
                    <span style={{ fontSize: "0.6875rem", color: "#166534", textTransform: "uppercase", fontWeight: 700 }}>
                      ✅ Valid & Ready
                    </span>
                    <div style={{ fontSize: "1.25rem", fontWeight: 900, color: "#15803D", marginTop: 2 }}>
                      {bulkRows.filter((r) => r.isValid).length}
                    </div>
                  </div>

                  <div
                    style={{
                      background: bulkRows.some((r) => !r.isValid) ? "#FEF2F2" : "#F8FAFC",
                      border: bulkRows.some((r) => !r.isValid) ? "1px solid #FECACA" : "1px solid #E2E8F0",
                      borderRadius: 8,
                      padding: "10px 14px",
                    }}
                  >
                    <span
                      style={{
                        fontSize: "0.6875rem",
                        color: bulkRows.some((r) => !r.isValid) ? "#991B1B" : "#64748B",
                        textTransform: "uppercase",
                        fontWeight: 700,
                      }}
                    >
                      ⚠️ Issues / Incomplete
                    </span>
                    <div
                      style={{
                        fontSize: "1.25rem",
                        fontWeight: 900,
                        color: bulkRows.some((r) => !r.isValid) ? "#DC2626" : "#64748B",
                        marginTop: 2,
                      }}
                    >
                      {bulkRows.filter((r) => !r.isValid).length}
                    </div>
                  </div>
                </div>

                {/* Preview Table */}
                <div
                  style={{
                    border: "1px solid #E2E8F0",
                    borderRadius: 8,
                    maxHeight: 260,
                    overflowY: "auto",
                    background: "#FFFFFF",
                  }}
                >
                  <table className="admin-table" style={{ fontSize: "0.75rem", margin: 0 }}>
                    <thead style={{ position: "sticky", top: 0, background: "#F1F5F9", zIndex: 1 }}>
                      <tr>
                        <th style={{ padding: "6px 10px" }}>#</th>
                        <th style={{ padding: "6px 10px" }}>Status</th>
                        <th style={{ padding: "6px 10px" }}>Emp Code</th>
                        <th style={{ padding: "6px 10px" }}>Full Name</th>
                        <th style={{ padding: "6px 10px" }}>Official Email</th>
                        <th style={{ padding: "6px 10px" }}>Phone</th>
                        <th style={{ padding: "6px 10px" }}>Role</th>
                        <th style={{ padding: "6px 10px" }}>Branch</th>
                        <th style={{ padding: "6px 10px" }}>Team Leader</th>
                      </tr>
                    </thead>
                    <tbody>
                      {bulkRows.slice(0, 100).map((r) => (
                        <tr key={r.rowNum} style={{ background: r.isValid ? "transparent" : "#FFF1F2" }}>
                          <td style={{ padding: "6px 10px", color: "#64748B" }}>{r.rowNum}</td>
                          <td style={{ padding: "6px 10px" }}>
                            {r.isValid ? (
                              <span style={{ color: "#16A34A", fontWeight: 700 }}>✓ Ready</span>
                            ) : (
                              <span style={{ color: "#DC2626", fontWeight: 700 }}>⚠️ {r.errorMsg}</span>
                            )}
                          </td>
                          <td style={{ padding: "6px 10px", fontFamily: "monospace", fontWeight: 700 }}>
                            {r.empCode || "—"}
                          </td>
                          <td style={{ padding: "6px 10px", fontWeight: 600, color: "#0F172A" }}>{r.name}</td>
                          <td style={{ padding: "6px 10px", color: "#2563EB" }}>{r.email}</td>
                          <td style={{ padding: "6px 10px" }}>{r.phone || "—"}</td>
                          <td style={{ padding: "6px 10px" }}>
                            {(() => {
                              const roleUpper = (r.role || "").toUpperCase();
                              if (roleUpper === "BRANCH_MANAGER") {
                                return <span style={{ background: "#F5F3FF", color: "#6D28D9", border: "1px solid #DDD6FE", padding: "2px 8px", borderRadius: 6, fontWeight: 700, fontSize: "0.72rem" }}>👑 Branch Manager</span>;
                              }
                              if (roleUpper === "TEAM_LEADER") {
                                return <span style={{ background: "#EEF2FF", color: "#4338CA", border: "1px solid #C7D2FE", padding: "2px 8px", borderRadius: 6, fontWeight: 700, fontSize: "0.72rem" }}>🛡️ Team Leader</span>;
                              }
                              if (roleUpper === "CREDIT") {
                                return <span style={{ background: "#ECFDF5", color: "#047857", border: "1px solid #A7F3D0", padding: "2px 8px", borderRadius: 6, fontWeight: 700, fontSize: "0.72rem" }}>🔍 Credit</span>;
                              }
                              if (roleUpper === "COLLECTION_TEAM" || roleUpper === "COLLECTION") {
                                return <span style={{ background: "#FFFBEB", color: "#B45309", border: "1px solid #FDE68A", padding: "2px 8px", borderRadius: 6, fontWeight: 700, fontSize: "0.72rem" }}>⚖️ Collection</span>;
                              }
                              if (roleUpper === "COLLECTION_MANAGEMENT") {
                                return <span style={{ background: "#FEF3C7", color: "#92400E", border: "1px solid #FCD34D", padding: "2px 8px", borderRadius: 6, fontWeight: 700, fontSize: "0.72rem" }}>💼 Collection Mgr</span>;
                              }
                              if (roleUpper === "OPERATIONS" || roleUpper === "ACCOUNTANT") {
                                return <span style={{ background: "#ECFEFF", color: "#0E7490", border: "1px solid #A5F3FC", padding: "2px 8px", borderRadius: 6, fontWeight: 700, fontSize: "0.72rem" }}>💰 Accounts</span>;
                              }
                              if (roleUpper === "SANCTION") {
                                return <span style={{ background: "#FFF1F2", color: "#BE123C", border: "1px solid #FECDD3", padding: "2px 8px", borderRadius: 6, fontWeight: 700, fontSize: "0.72rem" }}>🏦 Sanction</span>;
                              }
                              if (roleUpper === "FIELD_OFFICER" || roleUpper === "FIELD") {
                                return <span style={{ background: "#F1F5F9", color: "#334155", border: "1px solid #CBD5E1", padding: "2px 8px", borderRadius: 6, fontWeight: 700, fontSize: "0.72rem" }}>📍 Field</span>;
                              }
                              return <span style={{ background: "#F0FDF4", color: "#15803D", border: "1px solid #BBF7D0", padding: "2px 8px", borderRadius: 6, fontWeight: 700, fontSize: "0.72rem" }}>📞 Telecaller</span>;
                            })()}
                          </td>
                          <td style={{ padding: "6px 10px", fontWeight: 600, color: "#1E293B" }}>{r.branch || "Noida"}</td>
                          <td style={{ padding: "6px 10px" }}>
                            {(() => {
                              const roleUpper = (r.role || "").toUpperCase();
                              if (roleUpper === "TEAM_LEADER") {
                                return <span style={{ color: "#059669", fontWeight: 700, fontSize: "0.75rem" }}>— (Self / TL)</span>;
                              }
                              if (roleUpper === "BRANCH_MANAGER" || roleUpper === "ADMIN") {
                                return <span style={{ color: "#6D28D9", fontWeight: 600, fontSize: "0.75rem" }}>— (Branch Manager)</span>;
                              }
                              return r.tl ? (
                                <span style={{ fontWeight: 600, color: "#0F172A", fontSize: "0.75rem" }}>👤 {r.tl}</span>
                              ) : (
                                <span style={{ color: "#4F46E5", fontSize: "0.75rem", fontWeight: 600 }}>⚡ Auto-assign</span>
                              );
                            })()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {bulkRows.length > 100 && (
                  <div style={{ fontSize: "0.6875rem", color: "#64748B", textAlign: "right", marginTop: 4 }}>
                    Showing first 100 of {bulkRows.length} rows (all {bulkRows.length} rows will be processed)
                  </div>
                )}
              </div>
            )}

            {/* Results Display */}
            {bulkResult && (
              <div
                style={{
                  background: "#F8FAFC",
                  border: "1px solid #E2E8F0",
                  borderRadius: 10,
                  padding: "16px 20px",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
                  <div
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: "50%",
                      background: "#16A34A",
                      color: "#FFF",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: "1.1rem",
                      fontWeight: 800,
                    }}
                  >
                    ✓
                  </div>
                  <div>
                    <div style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.9375rem" }}>
                      Bulk Import Execution Completed
                    </div>
                    <div style={{ fontSize: "0.75rem", color: "#64748B" }}>
                      Processed {bulkResult.total} staff records into the database.
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(3, 1fr)",
                    gap: 12,
                    marginBottom: 14,
                  }}
                >
                  <div style={{ background: "#F0FDF4", border: "1px solid #BBF7D0", borderRadius: 8, padding: "10px" }}>
                    <span style={{ fontSize: "0.6875rem", color: "#166534", fontWeight: 700 }}>NEW STAFF CREATED</span>
                    <div style={{ fontSize: "1.5rem", fontWeight: 900, color: "#15803D" }}>{bulkResult.created}</div>
                  </div>
                  <div style={{ background: "#EFF6FF", border: "1px solid #BFDBFE", borderRadius: 8, padding: "10px" }}>
                    <span style={{ fontSize: "0.6875rem", color: "#1E40AF", fontWeight: 700 }}>EXISTING UPDATED</span>
                    <div style={{ fontSize: "1.5rem", fontWeight: 900, color: "#2563EB" }}>{bulkResult.updated}</div>
                  </div>
                  <div style={{ background: "#FFFBEB", border: "1px solid #FDE68A", borderRadius: 8, padding: "10px" }}>
                    <span style={{ fontSize: "0.6875rem", color: "#92400E", fontWeight: 700 }}>SKIPPED</span>
                    <div style={{ fontSize: "1.5rem", fontWeight: 900, color: "#D97706" }}>{bulkResult.skipped}</div>
                  </div>
                </div>

                {bulkResult.errors && bulkResult.errors.length > 0 && (
                  <div style={{ marginTop: 10 }}>
                    <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "#DC2626", marginBottom: 6 }}>
                      Issues Encountered ({bulkResult.errors.length}):
                    </div>
                    <div
                      style={{
                        maxHeight: 120,
                        overflowY: "auto",
                        background: "#FEF2F2",
                        border: "1px solid #FECACA",
                        borderRadius: 6,
                        padding: "8px 12px",
                        fontSize: "0.6875rem",
                        color: "#991B1B",
                        fontFamily: "monospace",
                      }}
                    >
                      {bulkResult.errors.map((err, i) => (
                        <div key={i}>• {err}</div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Bottom Actions */}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, paddingTop: 10, borderTop: "1px solid #E2E8F0" }}>
              {!bulkResult ? (
                <>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={bulkImporting}
                    onClick={() => setBulkModal(false)}
                  >
                    Cancel
                  </button>
                  {bulkRows.length > 0 && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={bulkImporting || bulkRows.filter((r) => r.isValid).length === 0}
                      onClick={handleBulkImportSubmit}
                      style={{
                        background: "linear-gradient(135deg, #0d9488 0%, #059669 100%)",
                        color: "#FFFFFF",
                        fontWeight: 800,
                        border: "none",
                        borderRadius: 8,
                        padding: "8px 20px",
                        cursor: bulkImporting ? "not-allowed" : "pointer",
                        boxShadow: "0 2px 8px rgba(13, 148, 136, 0.35)",
                      }}
                    >
                      {bulkImporting
                        ? "Importing Staff Roster…"
                        : `🚀 Start Import (${bulkRows.filter((r) => r.isValid).length} Staff Members)`}
                    </button>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    handleResetBulk();
                    setBulkModal(false);
                  }}
                  style={{ fontWeight: 700, padding: "8px 20px" }}
                >
                  ✓ Done & Refresh Staff Directory
                </button>
              )}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

export default UsersPage;
