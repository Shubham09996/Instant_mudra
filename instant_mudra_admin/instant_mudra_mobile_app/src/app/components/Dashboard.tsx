import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import {
  ShieldCheck,
  CheckCircle2,
  Clock,
  Sparkles,
  Calendar,
  History,
  RefreshCw,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  Award,
  FileText,
  FileSignature,
  Download,
  Eye,
  ExternalLink,
  X,
  FileCheck2,
  Send,
  KeyRound,
  Lock,
  ShieldAlert,
  CheckCheck,
  RotateCcw,
} from "lucide-react";
import { MobileNav } from "./MobileNav";
import { storage } from "../utils/storage";
import { mobileApiService } from "../services/api";
import { formatINR } from "../utils/currency";
import { toast } from "sonner";

export function Dashboard() {
  const navigate = useNavigate();
  const [user, setUser] = useState<any | null>(null);
  const [profile, setProfile] = useState<any | null>(null);
  const [activeLoan, setActiveLoan] = useState<any | null>(null);
  const [pastLoans, setPastLoans] = useState<any[]>([]);
  const [expandedOldLoan, setExpandedOldLoan] = useState<string | null>(null);
  const [sanctionLetter, setSanctionLetter] = useState<any | null>(null);
  const [loanAgreement, setLoanAgreement] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // In-App Document Verification & Acceptance State
  const [sanctionStep, setSanctionStep] = useState<'initial' | 'otp_sent' | 'verified' | 'accepted'>('initial');
  const [sanctionOtp, setSanctionOtp] = useState<string[]>(["", "", "", "", "", ""]);
  const [agreementStep, setAgreementStep] = useState<'initial' | 'otp_sent' | 'verified' | 'accepted'>('initial');
  const [agreementOtp, setAgreementOtp] = useState<string[]>(["", "", "", "", "", ""]);
  const [otpLoading, setOtpLoading] = useState(false);
  const [acceptingDoc, setAcceptingDoc] = useState(false);
  const [sanctionResendTimer, setSanctionResendTimer] = useState(0);
  const [agreementResendTimer, setAgreementResendTimer] = useState(0);

  useEffect(() => {
    let t: any;
    if (sanctionResendTimer > 0) {
      t = setInterval(() => setSanctionResendTimer(s => s - 1), 1000);
    }
    return () => clearInterval(t);
  }, [sanctionResendTimer]);

  useEffect(() => {
    let t: any;
    if (agreementResendTimer > 0) {
      t = setInterval(() => setAgreementResendTimer(s => s - 1), 1000);
    }
    return () => clearInterval(t);
  }, [agreementResendTimer]);

  // Document viewer modal state
  const [activeDocModal, setActiveDocModal] = useState<{
    open: boolean;
    title: string;
    fileName: string;
    url: string;
    docType: string;
    uploadedAt?: string;
    blobUrl?: string | null;
    blob?: Blob | null;
    arrayBuffer?: ArrayBuffer | null;
    loading?: boolean;
    error?: string | null;
  } | null>(null);

  // PDF.js Canvas Page Renderer: Renders PDF pages directly into HTML canvas inside the modal
  useEffect(() => {
    let isCancelled = false;
    if (!activeDocModal?.open || !activeDocModal?.arrayBuffer) return;

    const renderPdfPages = async () => {
      try {
        const pdfjs = (window as any).pdfjsLib;
        if (!pdfjs) return;

        const loadingTask = pdfjs.getDocument({ data: activeDocModal.arrayBuffer });
        const pdf = await loadingTask.promise;
        if (isCancelled) return;

        const container = document.getElementById("pdf-canvas-viewer");
        if (!container) return;
        container.innerHTML = "";

        for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
          if (isCancelled) break;
          const page = await pdf.getPage(pageNum);
          const viewport = page.getViewport({ scale: 1.4 });

          const pageWrapper = document.createElement("div");
          pageWrapper.className = "w-full mb-3 bg-white rounded-xl overflow-hidden shadow-lg flex justify-center";

          const canvas = document.createElement("canvas");
          canvas.className = "w-full h-auto block";
          const context = canvas.getContext("2d");
          canvas.height = viewport.height;
          canvas.width = viewport.width;

          await page.render({ canvasContext: context!, viewport }).promise;
          pageWrapper.appendChild(canvas);
          container.appendChild(pageWrapper);
        }

        // Hide backup object if canvas rendered pages
        const backup = document.getElementById("pdf-backup-object");
        if (backup && pdf.numPages > 0) {
          backup.style.display = "none";
        }
      } catch (err) {
        console.error("PDF.js render error:", err);
      }
    };

    renderPdfPages();
    return () => {
      isCancelled = true;
    };
  }, [activeDocModal?.arrayBuffer, activeDocModal?.open]);

  useEffect(() => {
    let currentUser = storage.getUser();
    let token = storage.getToken();

    if (!currentUser || !token) {
      navigate("/");
      return;
    }

    setUser(currentUser);
    loadSanctionedLoanData(currentUser.id, token);
  }, [navigate]);

  const loadSanctionedLoanData = async (userId: string | number, token: string) => {
    setLoading(true);
    try {
      const liveProfile = await mobileApiService.fetchCustomerProfile(userId, token);
      setProfile(liveProfile);
      storage.setProfile(liveProfile);

      const {
        activeLoan: newLoan,
        pastLoans: oldLoans,
        sanctionLetter: sLetter,
        loanAgreement: lAgreement,
      } = mobileApiService.extractSanctionedLoans(liveProfile);

      setActiveLoan(newLoan);
      setPastLoans(oldLoans);
      setSanctionLetter(sLetter);
      setLoanAgreement(lAgreement);

      // Initialize In-App Verification & Acceptance state based on live stage
      const targetLead = newLoan || (oldLoans && oldLoans[0]) || null;
      const rawSt = String(targetLead?.rawLeadStatus || targetLead?.status || profile?.leads?.[0]?.status || '').toUpperCase();
      if (['AGREEMENT_ACCEPTED', 'AGREEMENT_APPROVED', 'AGREEMENT_SIGNED', 'ENACH_PENDING', 'ENACH_ACTIVE', 'DISBURSED', 'ACTIVE', 'COMPLETED', 'CLOSED'].includes(rawSt)) {
        setSanctionStep('accepted');
        setAgreementStep('accepted');
      } else if (['SANCTION_ACCEPTED', 'SANCTION_APPROVED', 'AGREEMENT_SENT', 'AGREEMENT_PENDING'].includes(rawSt)) {
        setSanctionStep('accepted');
        setAgreementStep('initial');
      } else {
        // SANCTION_SENT or fresh sanction awaiting borrower in-app OTP verification
        setSanctionStep('initial');
        setAgreementStep('initial');
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to load live loan details");
    } finally {
      setLoading(false);
    }
  };

  const handleRefresh = () => {
    const token = storage.getToken();
    const currentUser = storage.getUser();
    if (currentUser?.id && token) {
      toast.info("Syncing live sanction records...");
      loadSanctionedLoanData(currentUser.id, token);
    }
  };

  const handleCopyId = (id: string) => {
    navigator.clipboard.writeText(id);
    setCopiedId(id);
    toast.success(`Copied Loan ID: ${id}`);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleOpenDoc = async (doc: any, title: string) => {
    if (!doc) {
      toast.error("Document is being generated by credit team");
      return;
    }
    const customerId = user?.id || profile?.dbId || profile?.id || 1;
    const cleanFileName = doc.fileName || (title.includes("Sanction") ? `${customerId}_sanction_letter_accepted.pdf` : `${customerId}_signed_loan_agreement.pdf`);
    const docTitle = title || doc.name || doc.docType || "Document";

    setActiveDocModal({
      open: true,
      title: docTitle,
      fileName: cleanFileName,
      url: doc.url || doc.downloadUrl || "#",
      docType: doc.docType || title,
      uploadedAt: doc.uploadedAt || "Recent",
      blobUrl: null,
      blob: null,
      arrayBuffer: null,
      loading: true,
      error: null,
    });

    const token = storage.getToken();
    if (!token) {
      setActiveDocModal(prev => prev ? { ...prev, loading: false } : null);
      return;
    }

    try {
      const res = await mobileApiService.fetchDocumentBlob(cleanFileName, token);
      if (res.success && res.blobUrl) {
        setActiveDocModal(prev => prev ? {
          ...prev,
          blobUrl: res.blobUrl,
          blob: res.blob,
          arrayBuffer: res.arrayBuffer,
          loading: false
        } : null);
      } else {
        setActiveDocModal(prev => prev ? { ...prev, loading: false, error: res.error || "Unable to load document stream" } : null);
      }
    } catch {
      setActiveDocModal(prev => prev ? { ...prev, loading: false } : null);
    }
  };

  const handleDownloadDoc = () => {
    if (!activeDocModal) return;
    const fileName = activeDocModal.fileName;
    const blobUrl = activeDocModal.blobUrl;
    const directUrl = `${ADMIN_API_BASE}/documents/file/${fileName}`;

    toast.info(`Downloading ${fileName}...`);

    try {
      const a = document.createElement("a");
      a.href = blobUrl || directUrl;
      a.download = fileName;
      a.target = "_blank";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      toast.success(`Downloaded ${fileName}`);
    } catch {
      window.open(directUrl, "_blank");
    }
  };

  const handleDocOtpChange = (
    index: number,
    value: string,
    docType: 'sanction' | 'agreement'
  ) => {
    if (!/^\d*$/.test(value)) return;
    const isS = docType === 'sanction';
    const current = isS ? [...sanctionOtp] : [...agreementOtp];
    current[index] = value.slice(-1);
    if (isS) setSanctionOtp(current);
    else setAgreementOtp(current);

    if (value && index < 5) {
      const nextInput = document.getElementById(`${docType}-otp-${index + 1}`);
      nextInput?.focus();
    }
  };

  const handleDocOtpKeyDown = (
    index: number,
    e: React.KeyboardEvent<HTMLInputElement>,
    docType: 'sanction' | 'agreement'
  ) => {
    const isS = docType === 'sanction';
    const current = isS ? sanctionOtp : agreementOtp;
    if (e.key === "Backspace" && !current[index] && index > 0) {
      const prevInput = document.getElementById(`${docType}-otp-${index - 1}`);
      prevInput?.focus();
    }
  };

  const handleSendSanctionOtp = async () => {
    const targetLeadId = activeLoan?.leadId || activeLoan?.id || profile?.applicationsList?.[0]?.id || profile?.leads?.[0]?.id || profile?.leadId || pastLoans?.[0]?.leadId || pastLoans?.[0]?.id || user?.id;
    const targetEmail = user?.email || profile?.email;
    const targetMobile = user?.phone || user?.mobile || profile?.mobile;

    if (!targetLeadId) {
      toast.error("Loan application ID could not be identified.");
      return;
    }

    setOtpLoading(true);
    toast.info("Sending verification code to registered email...");
    try {
      const res = await mobileApiService.sendDocOtp(
        targetLeadId,
        'sanction',
        targetEmail,
        targetMobile
      );
      if (res.success) {
        setSanctionStep('otp_sent');
        setSanctionResendTimer(45);
        toast.success(res.message || "OTP sent to your registered email!");
      } else {
        toast.error(res.message || "Failed to send OTP.");
      }
    } catch (err: any) {
      toast.error(err?.message || "Error sending OTP.");
    } finally {
      setOtpLoading(false);
    }
  };

  const handleVerifySanctionOtp = async () => {
    const fullOtp = sanctionOtp.join('').trim();
    if (fullOtp.length < 6) {
      toast.error("Please enter complete 6-digit OTP");
      return;
    }
    const targetLeadId = activeLoan?.leadId || activeLoan?.id || profile?.applicationsList?.[0]?.id || profile?.leads?.[0]?.id || profile?.leadId || pastLoans?.[0]?.leadId || pastLoans?.[0]?.id || user?.id;
    const targetEmail = user?.email || profile?.email;
    const targetMobile = user?.phone || user?.mobile || profile?.mobile;

    setOtpLoading(true);
    try {
      const res = await mobileApiService.verifyDocOtp(
        targetLeadId,
        'sanction',
        fullOtp,
        targetEmail,
        targetMobile
      );
      if (res.success) {
        setSanctionStep('verified');
        toast.success("Sanction Letter unlocked! Review terms and click Accept.");
      } else {
        toast.error(res.message || "Invalid OTP code.");
      }
    } catch (err: any) {
      toast.error(err?.message || "Error verifying OTP.");
    } finally {
      setOtpLoading(false);
    }
  };

  const handleAcceptSanction = async () => {
    const targetLeadId = activeLoan?.leadId || activeLoan?.id || profile?.applicationsList?.[0]?.id || profile?.leads?.[0]?.id || profile?.leadId || pastLoans?.[0]?.leadId || pastLoans?.[0]?.id || user?.id;
    if (!targetLeadId) {
      toast.error("Loan application ID could not be identified.");
      return;
    }
    setAcceptingDoc(true);
    try {
      const res = await mobileApiService.acceptDoc(
        targetLeadId,
        'sanction'
      );
      if (res.success) {
        setSanctionStep('accepted');
        setActiveLoan((prev: any) => prev ? {
          ...prev,
          status: 'SANCTION_ACCEPTED',
          rawLeadStatus: 'SANCTION_ACCEPTED',
          cycleTag: 'Sanction Accepted'
        } : prev);
        toast.success("🎉 Sanction Letter Accepted! Now proceed to the Loan Agreement.");
        // Refresh live records
        const token = storage.getToken();
        if (user?.id && token) {
          loadSanctionedLoanData(user.id, token);
        }
      } else {
        toast.error(res.message || "Failed to accept sanction.");
      }
    } catch (err: any) {
      toast.error(err?.message || "Error accepting sanction.");
    } finally {
      setAcceptingDoc(false);
    }
  };

  const handleSendAgreementOtp = async () => {
    const targetLeadId = activeLoan?.leadId || activeLoan?.id || profile?.applicationsList?.[0]?.id || profile?.leads?.[0]?.id || profile?.leadId || pastLoans?.[0]?.leadId || pastLoans?.[0]?.id || user?.id;
    const targetEmail = user?.email || profile?.email;
    const targetMobile = user?.phone || user?.mobile || profile?.mobile;

    if (!targetLeadId) {
      toast.error("Loan application ID could not be identified.");
      return;
    }

    setOtpLoading(true);
    toast.info("Sending agreement verification code to email...");
    try {
      const res = await mobileApiService.sendDocOtp(
        targetLeadId,
        'agreement',
        targetEmail,
        targetMobile
      );
      if (res.success) {
        setAgreementStep('otp_sent');
        setAgreementResendTimer(45);
        toast.success(res.message || "Agreement verification OTP sent to your registered email!");
      } else {
        toast.error(res.message || "Failed to send agreement OTP.");
      }
    } catch (err: any) {
      toast.error(err?.message || "Error sending OTP.");
    } finally {
      setOtpLoading(false);
    }
  };

  const handleVerifyAgreementOtp = async () => {
    const fullOtp = agreementOtp.join('').trim();
    if (fullOtp.length < 6) {
      toast.error("Please enter complete 6-digit OTP");
      return;
    }
    const targetLeadId = activeLoan?.leadId || activeLoan?.id || profile?.applicationsList?.[0]?.id || profile?.leads?.[0]?.id || profile?.leadId || pastLoans?.[0]?.leadId || pastLoans?.[0]?.id || user?.id;
    const targetEmail = user?.email || profile?.email;
    const targetMobile = user?.phone || user?.mobile || profile?.mobile;

    setOtpLoading(true);
    try {
      const res = await mobileApiService.verifyDocOtp(
        targetLeadId,
        'agreement',
        fullOtp,
        targetEmail,
        targetMobile
      );
      if (res.success) {
        setAgreementStep('verified');
        toast.success("Loan Agreement unlocked! Review contract and click Sign.");
      } else {
        toast.error(res.message || "Invalid OTP code.");
      }
    } catch (err: any) {
      toast.error(err?.message || "Error verifying OTP.");
    } finally {
      setOtpLoading(false);
    }
  };

  const handleAcceptAgreement = async () => {
    const targetLeadId = activeLoan?.leadId || activeLoan?.id || profile?.applicationsList?.[0]?.id || profile?.leads?.[0]?.id || profile?.leadId || pastLoans?.[0]?.leadId || pastLoans?.[0]?.id || user?.id;
    if (!targetLeadId) {
      toast.error("Loan application ID could not be identified.");
      return;
    }
    setAcceptingDoc(true);
    try {
      const res = await mobileApiService.acceptDoc(
        targetLeadId,
        'agreement'
      );
      if (res.success) {
        setAgreementStep('accepted');
        setActiveLoan((prev: any) => prev ? {
          ...prev,
          status: 'AGREEMENT_ACCEPTED',
          rawLeadStatus: 'AGREEMENT_ACCEPTED',
          cycleTag: 'Agreement Accepted'
        } : prev);
        toast.success("🎉 Loan Agreement Accepted! Routed to Accounts for payout.");
        const token = storage.getToken();
        if (user?.id && token) {
          loadSanctionedLoanData(user.id, token);
        }
      } else {
        toast.error(res.message || "Failed to sign agreement.");
      }
    } catch (err: any) {
      toast.error(err?.message || "Error signing agreement.");
    } finally {
      setAcceptingDoc(false);
    }
  };

  const firstName = user?.name ? user.name.split(" ")[0] : "Borrower";

  const formatLoanDisplayStatus = (st?: string) => {
    if (agreementStep === 'accepted') return 'AGREEMENT ACCEPTED';
    if (sanctionStep === 'accepted') return 'SANCTION ACCEPTED';
    if (!st) return 'SANCTION PENDING';
    const upper = String(st).toUpperCase().replace(/_/g, ' ').trim();
    if (upper === 'SANCTION APPROVED' || upper === 'SANCTION ACCEPTED') return 'SANCTION ACCEPTED';
    if (upper === 'AGREEMENT APPROVED' || upper === 'AGREEMENT ACCEPTED' || upper === 'AGREEMENT SIGNED') return 'AGREEMENT ACCEPTED';
    if (upper === 'SANCTION SENT' || upper === 'SANCTION PENDING') return 'SANCTION PENDING';
    return upper;
  };

  return (
    <div
      className="flex-1 flex flex-col justify-between text-white min-h-full select-none"
      style={{
        background: "radial-gradient(ellipse at 50% 0%, #200E35 0%, #120924 50%, #0A0515 100%)",
      }}
    >
      {/* Scrollable Content Container with Safe Area Top for Status Bar */}
      <div
        className="flex-1 px-4 pb-24 space-y-4 overflow-y-auto no-scrollbar"
        style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 12px)" }}
      >
        {/* ===================================================================== */}
        {/* TOP BRAND HEADER (Official Admin Logo + Live Link Indicator)          */}
        {/* ===================================================================== */}
        <div className="flex items-center justify-between pt-1 pb-3 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <img
              src="/logo.png"
              alt="Friendly Salary"
              className="h-8 w-auto object-contain"
              style={{ filter: "drop-shadow(0 2px 6px rgba(0, 0, 0, 0.5))" }}
            />
            <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-bold text-emerald-300">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>LIVE</span>
            </div>
          </div>

          <button
            onClick={handleRefresh}
            title="Refresh Live Sanction Records"
            className="p-2 rounded-xl bg-white/10 hover:bg-white/15 text-slate-300 hover:text-white border border-white/10 active:scale-95 transition-all shadow-sm flex items-center gap-1.5 text-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-[#D5468E]" : ""}`} />
            <span className="hidden xs:inline text-[11px] font-medium">Sync</span>
          </button>
        </div>

        {/* ===================================================================== */}
        {/* BORROWER GREETING RIBBON                                             */}
        {/* ===================================================================== */}
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-1.5">
              <h1 className="font-extrabold text-white text-lg tracking-tight">
                Hi, {firstName}
              </h1>
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            </div>
            <p className="text-[11px] font-medium text-slate-400 mt-0.5">
              Verified Sanctioned Portfolio
            </p>
          </div>

          <div className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-fuchsia-500/10 border border-fuchsia-500/25 text-fuchsia-300 text-[10px] font-bold uppercase tracking-wider">
            <Sparkles className="w-3 h-3 text-[#D5468E]" />
            <span>
              {agreementStep === 'accepted' ? 'Agreement Accepted' : sanctionStep === 'accepted' ? 'Sanction Accepted' : 'Sanctioned'}
            </span>
          </div>
        </div>

        {/* Loading Spinner */}
        {loading ? (
          <div className="py-24 flex flex-col items-center justify-center text-slate-400 gap-3">
            <div className="w-9 h-9 border-3 border-fuchsia-500/30 border-t-[#D5468E] rounded-full animate-spin" />
            <p className="text-xs font-semibold text-slate-300">Retrieving live sanction records...</p>
          </div>
        ) : (
          <>
            {/* ================================================================= */}
            {/* SECTION 1: NEW SANCTIONED LOAN (CURRENT ACTIVE)                   */}
            {/* ================================================================= */}
            {activeLoan && (
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-bold text-slate-400 tracking-wider uppercase flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#D5468E] animate-pulse" />
                    Active Loan (New)
                  </span>
                  <span
                    className="text-[10px] font-bold text-white px-2 py-0.5 rounded-full"
                    style={{
                      background: "linear-gradient(135deg, #D5468E 0%, #7E22CE 100%)",
                      boxShadow: "0 2px 8px rgba(213, 70, 142, 0.4)",
                    }}
                  >
                    {activeLoan.cycleTag}
                  </span>
                </div>

                <div
                  className="rounded-3xl p-5 relative overflow-hidden transition-all duration-300"
                  style={{
                    background: "linear-gradient(145deg, #1A0D33 0%, #120924 60%, #0A0515 100%)",
                    border: "1px solid rgba(213, 70, 142, 0.35)",
                    boxShadow: "0 20px 50px -15px rgba(213, 70, 142, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.12)",
                  }}
                >
                  {/* Neon Glow Accents */}
                  <div className="absolute top-0 right-0 w-44 h-44 bg-[#D5468E]/15 rounded-full blur-3xl pointer-events-none" />
                  <div className="absolute bottom-0 left-0 w-36 h-36 bg-[#7E22CE]/15 rounded-full blur-3xl pointer-events-none" />

                  {/* Top Meta Row */}
                  <div className="flex items-center justify-between pb-3 border-b border-white/10 text-xs relative z-10">
                    <div className="flex items-center gap-2">
                      <span className="text-slate-400 text-[10px] uppercase font-bold tracking-wider">
                        Loan ID:
                      </span>
                      <button
                        onClick={() => handleCopyId(activeLoan.id)}
                        className="inline-flex items-center gap-1 font-mono font-bold text-white text-xs px-2 py-0.5 rounded-lg bg-white/10 hover:bg-white/20 transition-all border border-white/10"
                        title="Click to copy Loan ID"
                      >
                        <span>{activeLoan.id}</span>
                        {copiedId === activeLoan.id ? (
                          <Check className="w-3 h-3 text-emerald-400" />
                        ) : (
                          <Copy className="w-3 h-3 text-slate-400" />
                        )}
                      </button>
                    </div>

                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black tracking-wider uppercase bg-emerald-500/20 text-emerald-400 border border-emerald-500/40">
                      {formatLoanDisplayStatus(activeLoan.status)}
                    </span>
                  </div>

                  {/* Principal Sanctioned Hero */}
                  <div className="py-4 relative z-10">
                    <span className="text-slate-400 text-[11px] font-medium tracking-wide uppercase">
                      Sanction Limit (Approved Principal)
                    </span>
                    <div className="flex items-baseline gap-2 mt-1">
                      <span className="text-3xl font-black tracking-tight text-white drop-shadow-[0_2px_12px_rgba(255,255,255,0.2)]">
                        {formatINR(activeLoan.principal)}
                      </span>
                      <span className="text-[11px] font-semibold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/20">
                        Disbursed: {formatINR(activeLoan.disbursed)}
                      </span>
                    </div>
                  </div>

                  {/* Repayment Progress Gauge Bar */}
                  <div className="py-2 relative z-10">
                    <div className="flex items-center justify-between text-[11px] mb-1.5">
                      <span className="text-slate-400">Repayment Track</span>
                      <span className="font-bold text-fuchsia-300">
                        {Math.max(
                          0,
                          Math.min(
                            100,
                            Math.round(
                              ((activeLoan.totalPayable - activeLoan.outstanding) /
                                (activeLoan.totalPayable || 1)) *
                                100
                            )
                          )
                        )}
                        % Cleared
                      </span>
                    </div>
                    <div className="w-full h-2.5 bg-white/10 rounded-full overflow-hidden p-0.5">
                      <div
                        className="h-full rounded-full transition-all duration-700"
                        style={{
                          width: `${Math.max(
                            8,
                            Math.min(
                              100,
                              Math.round(
                                ((activeLoan.totalPayable - activeLoan.outstanding) /
                                  (activeLoan.totalPayable || 1)) *
                                  100
                              )
                            )
                          )}%`,
                          background: "linear-gradient(90deg, #D5468E 0%, #7E22CE 60%, #10B981 100%)",
                          boxShadow: "0 0 10px rgba(213, 70, 142, 0.7)",
                        }}
                      />
                    </div>
                  </div>

                  {/* 4-Item Limited Sanction Grid */}
                  <div className="grid grid-cols-2 gap-2 pt-3 border-t border-white/10 text-xs relative z-10">
                    <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                      <span className="text-slate-400 block text-[10px] font-medium">Total Payable</span>
                      <span className="font-bold text-white text-sm mt-0.5 block">
                        {formatINR(activeLoan.totalPayable)}
                      </span>
                    </div>

                    <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                      <span className="text-slate-400 block text-[10px] font-medium">Outstanding Balance</span>
                      <span className="font-bold text-amber-300 text-sm mt-0.5 block">
                        {formatINR(activeLoan.outstanding)}
                      </span>
                    </div>

                    <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                      <span className="text-slate-400 block text-[10px] font-medium">Daily Interest ROI</span>
                      <span className="font-semibold text-slate-200 mt-0.5 block">
                        {activeLoan.interestRate}
                      </span>
                    </div>

                    <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                      <span className="text-slate-400 block text-[10px] font-medium">Net Disbursal</span>
                      <span className="font-semibold text-slate-200 mt-0.5 block">
                        {formatINR(activeLoan.disbursed)}
                      </span>
                    </div>
                  </div>

                  {/* Tenure & Due Date Strip */}
                  <div className="mt-3 pt-3 border-t border-white/10 flex items-center justify-between text-[11px] text-slate-300 relative z-10">
                    <div className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      <span>Tenure: <strong className="text-white">{activeLoan.tenure}</strong></span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-[#D5468E]" />
                      <span>Due Date: <strong className="text-white">{activeLoan.dueDate}</strong></span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ================================================================= */}
            {/* SECTION 2: OFFICIAL SANCTION & AGREEMENT VERIFICATION             */}
            {/* Strictly verified via Email OTP inside FriendlySalary App               */}
            {/* ================================================================= */}
            <div className="pt-1">
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-[11px] font-bold text-slate-400 tracking-wider uppercase flex items-center gap-1.5">
                  <FileCheck2 className="w-3.5 h-3.5 text-[#D5468E]" />
                  Official Loan Verification & Documents
                </span>
                <span className="text-[10px] font-semibold text-fuchsia-300 bg-fuchsia-500/10 px-2 py-0.5 rounded-full border border-fuchsia-500/25">
                  In-App OTP Verification
                </span>
              </div>

              <div className="space-y-3">
                {/* ============================================================= */}
                {/* 1. SANCTION LETTER CARD (VERIFICATION & ACCEPTANCE FLOW)      */}
                {/* ============================================================= */}
                <div
                  className="rounded-2xl p-4 transition-all"
                  style={{
                    background: "rgba(22, 12, 42, 0.85)",
                    backdropFilter: "blur(16px)",
                    border: sanctionStep === 'accepted' ? "1px solid rgba(16, 185, 129, 0.35)" : "1px solid rgba(213, 70, 142, 0.4)",
                    boxShadow: "0 8px 24px rgba(0, 0, 0, 0.35)",
                  }}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center text-white flex-shrink-0 shadow-md"
                      style={{
                        background: sanctionStep === 'accepted'
                          ? "linear-gradient(135deg, #10B981 0%, #059669 100%)"
                          : "linear-gradient(135deg, #D5468E 0%, #7E22CE 100%)"
                      }}
                    >
                      <FileText className="w-5 h-5" />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-fuchsia-300 uppercase tracking-wider">
                          Loan Sanction Letter
                        </span>
                        <span
                          className="text-[9px] font-bold px-2 py-0.5 rounded border"
                          style={{
                            background: sanctionStep === 'accepted' ? "rgba(16, 185, 129, 0.15)" : "rgba(213, 70, 142, 0.15)",
                            color: sanctionStep === 'accepted' ? "#34D399" : "#F472B6",
                            borderColor: sanctionStep === 'accepted' ? "rgba(16, 185, 129, 0.3)" : "rgba(213, 70, 142, 0.3)"
                          }}
                        >
                          {sanctionStep === 'accepted' ? "✓ SANCTION ACCEPTED" : sanctionStep === 'verified' ? "OTP VERIFIED" : "VERIFICATION PENDING"}
                        </span>
                      </div>

                      <h4 className="text-sm font-bold text-white mt-0.5 truncate">
                        {sanctionStep === 'accepted' ? "Sanction Letter (Accepted)" : (sanctionLetter?.name || "Sanction Letter (Terms)")}
                      </h4>

                      {/* State 1: Initial (Show Send OTP Button) */}
                      {sanctionStep === 'initial' && (
                        <div className="mt-2.5">
                          <p className="text-[11px] text-slate-300 leading-relaxed">
                            Your loan sanction has been issued by the Credit Committee. Tap below to send a 6-digit verification code to your email <strong>{user?.email || 'email'}</strong> to unlock and accept your sanction letter.
                          </p>
                          <div className="mt-3">
                            <button
                              onClick={handleSendSanctionOtp}
                              disabled={otpLoading}
                              className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#D5468E] to-[#7E22CE] text-white text-xs font-bold flex items-center justify-center gap-2 shadow-md shadow-fuchsia-900/30 active:scale-98 transition-all"
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>{otpLoading ? "Sending OTP..." : "⚡ Send OTP to Email"}</span>
                            </button>
                          </div>
                        </div>
                      )}

                      {/* State 2: OTP Sent (Show 6 Input Boxes & Verify Button) */}
                      {sanctionStep === 'otp_sent' && (
                        <div className="mt-2.5 animate-in fade-in duration-200">
                          <p className="text-[11px] text-amber-300 flex items-center gap-1 font-medium">
                            <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                            <span>Enter 6-digit OTP sent to {user?.email || 'your email'}:</span>
                          </p>

                          <div className="flex justify-center gap-1.5 xs:gap-2 my-2.5">
                            {sanctionOtp.map((digit, idx) => (
                              <input
                                key={idx}
                                id={`sanction-otp-${idx}`}
                                type="text"
                                inputMode="numeric"
                                maxLength={1}
                                value={digit}
                                onChange={(e) => handleDocOtpChange(idx, e.target.value, 'sanction')}
                                onKeyDown={(e) => handleDocOtpKeyDown(idx, e, 'sanction')}
                                className="w-9 h-11 text-center font-bold text-base rounded-xl bg-white/10 border border-fuchsia-500/40 text-white focus:outline-none focus:border-[#D5468E] focus:ring-2 focus:ring-[#D5468E]/30 transition-all"
                              />
                            ))}
                          </div>

                          <div className="flex items-center gap-2 mt-2">
                            <button
                              onClick={handleVerifySanctionOtp}
                              disabled={otpLoading || sanctionOtp.join('').length < 6}
                              className="flex-1 py-2 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-all shadow-sm"
                            >
                              <CheckCheck className="w-3.5 h-3.5" />
                              <span>{otpLoading ? "Verifying..." : "Verify OTP & Unlock"}</span>
                            </button>

                            <button
                              onClick={handleSendSanctionOtp}
                              disabled={otpLoading || sanctionResendTimer > 0}
                              className="py-2 px-2.5 rounded-xl bg-white/10 hover:bg-white/15 disabled:opacity-50 text-[11px] font-semibold text-slate-300"
                            >
                              {sanctionResendTimer > 0 ? `${sanctionResendTimer}s` : "Resend"}
                            </button>
                          </div>
                        </div>
                      )}

                      {/* State 3: OTP Verified (Unlocked: Show Terms & Accept Button) */}
                      {sanctionStep === 'verified' && (
                        <div className="mt-2.5 space-y-2.5 animate-in fade-in duration-200">
                          <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs space-y-1">
                            <div className="flex justify-between text-[11px]">
                              <span className="text-slate-300">Sanction Limit:</span>
                              <strong className="text-white font-mono">{formatINR(activeLoan?.principal || 0)}</strong>
                            </div>
                            <div className="flex justify-between text-[11px]">
                              <span className="text-slate-300">Daily ROI:</span>
                              <strong className="text-white">{activeLoan?.interestRate || "—"}</strong>
                            </div>
                            <div className="flex justify-between text-[11px]">
                              <span className="text-slate-300">Net Disbursal:</span>
                              <strong className="text-emerald-400 font-mono">{formatINR(activeLoan?.disbursed || activeLoan?.principal || 0)}</strong>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => handleOpenDoc(sanctionLetter, "Sanction Letter (Accepted)")}
                              className="py-2 px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition-all active:scale-95"
                            >
                              <Eye className="w-3.5 h-3.5 text-fuchsia-400" />
                              <span>View PDF</span>
                            </button>

                            <button
                              onClick={handleAcceptSanction}
                              disabled={acceptingDoc}
                              className="flex-1 py-2 px-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-md shadow-emerald-900/30 active:scale-98 transition-all"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>{acceptingDoc ? "Accepting..." : "✓ Accept Sanction Letter"}</span>
                            </button>
                          </div>
                        </div>
                      )}

                      {/* State 4: Accepted */}
                      {sanctionStep === 'accepted' && (
                        <div className="mt-2.5">
                          <p className="text-[11px] text-emerald-300 font-medium flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Sanction letter digitally verified and accepted by borrower in-app.</span>
                          </p>

                          <div className="mt-2.5 flex items-center gap-2">
                            <button
                              onClick={() => handleOpenDoc(sanctionLetter, "Sanction Letter (Accepted)")}
                              className="flex-1 py-2 px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition-all active:scale-95 shadow-sm"
                            >
                              <Eye className="w-3.5 h-3.5 text-[#D5468E]" />
                              <span>View Letter</span>
                            </button>
                            <button
                              onClick={() => handleOpenDoc(sanctionLetter, "Sanction Letter (Accepted)")}
                              className="py-2 px-3 rounded-xl bg-fuchsia-500/10 hover:bg-fuchsia-500/20 border border-fuchsia-500/30 text-xs font-semibold text-fuchsia-300 flex items-center gap-1 transition-all active:scale-95"
                              title="Open PDF"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span className="hidden xs:inline">PDF</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* ============================================================= */}
                {/* 2. SIGNED LOAN AGREEMENT CARD (VERIFICATION & E-SIGN FLOW)     */}
                {/* ============================================================= */}
                <div
                  className="rounded-2xl p-4 transition-all"
                  style={{
                    background: "rgba(22, 12, 42, 0.85)",
                    backdropFilter: "blur(16px)",
                    border: agreementStep === 'accepted' ? "1px solid rgba(16, 185, 129, 0.35)" : sanctionStep === 'accepted' ? "1px solid rgba(126, 34, 206, 0.4)" : "1px solid rgba(255, 255, 255, 0.1)",
                    opacity: sanctionStep !== 'accepted' ? 0.75 : 1,
                    boxShadow: "0 8px 24px rgba(0, 0, 0, 0.35)",
                  }}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center text-white flex-shrink-0 shadow-md"
                      style={{
                        background: agreementStep === 'accepted'
                          ? "linear-gradient(135deg, #10B981 0%, #059669 100%)"
                          : sanctionStep === 'accepted'
                            ? "linear-gradient(135deg, #7E22CE 0%, #482883 100%)"
                            : "#332244"
                      }}
                    >
                      {sanctionStep !== 'accepted' ? <Lock className="w-5 h-5 text-slate-400" /> : <FileSignature className="w-5 h-5" />}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-purple-300 uppercase tracking-wider">
                          Loan Agreement Contract
                        </span>
                        <span
                          className="text-[9px] font-bold px-2 py-0.5 rounded border"
                          style={{
                            background: agreementStep === 'accepted' ? "rgba(16, 185, 129, 0.15)" : sanctionStep === 'accepted' ? "rgba(126, 34, 206, 0.15)" : "rgba(255, 255, 255, 0.05)",
                            color: agreementStep === 'accepted' ? "#34D399" : sanctionStep === 'accepted' ? "#C084FC" : "#94A3B8",
                            borderColor: agreementStep === 'accepted' ? "rgba(16, 185, 129, 0.3)" : sanctionStep === 'accepted' ? "rgba(126, 34, 206, 0.3)" : "rgba(255, 255, 255, 0.1)"
                          }}
                        >
                          {sanctionStep !== 'accepted' ? "LOCKED" : agreementStep === 'accepted' ? "✓ AGREEMENT ACCEPTED" : agreementStep === 'verified' ? "OTP VERIFIED" : "EXECUTION PENDING"}
                        </span>
                      </div>

                      <h4 className="text-sm font-bold text-white mt-0.5 truncate">
                        {agreementStep === 'accepted' ? "Loan Agreement (Accepted)" : (loanAgreement?.name || "Loan Agreement Contract")}
                      </h4>

                      {/* Locked State: Sanction not accepted yet */}
                      {sanctionStep !== 'accepted' && (
                        <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                          🔒 This contract unlocks automatically once you complete OTP verification and accept the Sanction Letter above.
                        </p>
                      )}

                      {/* State 1: Sanction accepted, Agreement ready for OTP */}
                      {sanctionStep === 'accepted' && agreementStep === 'initial' && (
                        <div className="mt-2.5">
                          <p className="text-[11px] text-slate-300 leading-relaxed">
                            Your legal loan agreement contract is prepared. Tap below to send a verification code to your email <strong>{user?.email || 'email'}</strong> to unlock and digitally execute your agreement.
                          </p>
                          <div className="mt-3">
                            <button
                              onClick={handleSendAgreementOtp}
                              disabled={otpLoading}
                              className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#7E22CE] to-[#482883] hover:from-[#6B21A8] hover:to-[#3B1D6E] text-white text-xs font-bold flex items-center justify-center gap-2 shadow-md shadow-purple-900/30 active:scale-98 transition-all"
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>{otpLoading ? "Sending OTP..." : "⚡ Send OTP to Email"}</span>
                            </button>
                          </div>
                        </div>
                      )}

                      {/* State 2: Agreement OTP Sent */}
                      {sanctionStep === 'accepted' && agreementStep === 'otp_sent' && (
                        <div className="mt-2.5 animate-in fade-in duration-200">
                          <p className="text-[11px] text-amber-300 flex items-center gap-1 font-medium">
                            <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                            <span>Enter 6-digit agreement OTP sent to {user?.email || 'your email'}:</span>
                          </p>

                          <div className="flex justify-center gap-1.5 xs:gap-2 my-2.5">
                            {agreementOtp.map((digit, idx) => (
                              <input
                                key={idx}
                                id={`agreement-otp-${idx}`}
                                type="text"
                                inputMode="numeric"
                                maxLength={1}
                                value={digit}
                                onChange={(e) => handleDocOtpChange(idx, e.target.value, 'agreement')}
                                onKeyDown={(e) => handleDocOtpKeyDown(idx, e, 'agreement')}
                                className="w-9 h-11 text-center font-bold text-base rounded-xl bg-white/10 border border-purple-500/40 text-white focus:outline-none focus:border-[#7E22CE] focus:ring-2 focus:ring-[#7E22CE]/30 transition-all"
                              />
                            ))}
                          </div>

                          <div className="flex items-center gap-2 mt-2">
                            <button
                              onClick={handleVerifyAgreementOtp}
                              disabled={otpLoading || agreementOtp.join('').length < 6}
                              className="flex-1 py-2 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-all shadow-sm"
                            >
                              <CheckCheck className="w-3.5 h-3.5" />
                              <span>{otpLoading ? "Verifying..." : "Verify OTP & Unlock"}</span>
                            </button>

                            <button
                              onClick={handleSendAgreementOtp}
                              disabled={otpLoading || agreementResendTimer > 0}
                              className="py-2 px-2.5 rounded-xl bg-white/10 hover:bg-white/15 disabled:opacity-50 text-[11px] font-semibold text-slate-300"
                            >
                              {agreementResendTimer > 0 ? `${agreementResendTimer}s` : "Resend"}
                            </button>
                          </div>
                        </div>
                      )}

                      {/* State 3: Agreement Verified (Unlocked: Review & E-Sign) */}
                      {sanctionStep === 'accepted' && agreementStep === 'verified' && (
                        <div className="mt-2.5 space-y-2.5 animate-in fade-in duration-200">
                          <p className="text-[11px] text-purple-300 leading-relaxed">
                            Agreement contract unlocked. Review legal clauses and confirm your digital signature.
                          </p>

                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => handleOpenDoc(loanAgreement, "Loan Agreement (Accepted)")}
                              className="py-2 px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition-all active:scale-95"
                            >
                              <Eye className="w-3.5 h-3.5 text-purple-400" />
                              <span>View PDF</span>
                            </button>

                            <button
                              onClick={handleAcceptAgreement}
                              disabled={acceptingDoc}
                              className="flex-1 py-2 px-3 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-md shadow-purple-900/40 active:scale-98 transition-all"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>{acceptingDoc ? "Accepting..." : "✓ Accept Agreement"}</span>
                            </button>
                          </div>
                        </div>
                      )}

                      {/* State 4: Agreement Accepted */}
                      {agreementStep === 'accepted' && (
                        <div className="mt-2.5">
                          <p className="text-[11px] text-emerald-300 font-medium flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Digitally executed NBFC loan agreement contract. (Agreement Accepted)</span>
                          </p>

                          <div className="mt-2.5 flex items-center gap-2">
                            <button
                              onClick={() => handleOpenDoc(loanAgreement, "Loan Agreement (Accepted)")}
                              className="flex-1 py-2 px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition-all active:scale-95 shadow-sm"
                            >
                              <Eye className="w-3.5 h-3.5 text-purple-400" />
                              <span>View Agreement</span>
                            </button>
                            <button
                              onClick={() => handleOpenDoc(loanAgreement, "Loan Agreement (Accepted)")}
                              className="py-2 px-3 rounded-xl bg-purple-500/10 hover:bg-purple-500/20 border border-purple-500/30 text-xs font-semibold text-purple-300 flex items-center gap-1 transition-all active:scale-95"
                              title="Open PDF"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span className="hidden xs:inline">PDF</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>


            {/* ================================================================= */}
            {/* SECTION 3: OLD SANCTIONED LOANS (PREVIOUS CLOSED LOANS)           */}
            {/* ================================================================= */}
            <div className="pt-2">
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-[11px] font-bold text-slate-400 tracking-wider uppercase flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-[#D5468E]" />
                  Past Sanctioned Loans (Old)
                </span>
                <span className="text-xs font-semibold text-slate-400 px-2 py-0.5 rounded-full bg-white/5 border border-white/10">
                  {pastLoans.length} {pastLoans.length === 1 ? "Record" : "Records"}
                </span>
              </div>

              {pastLoans.length > 0 ? (
                <div className="space-y-2.5">
                  {pastLoans.map((oldLoan) => {
                    const isExpanded = expandedOldLoan === oldLoan.id;
                    return (
                      <div
                        key={oldLoan.id}
                        className="rounded-2xl p-4 transition-all"
                        style={{
                          background: "rgba(22, 12, 42, 0.75)",
                          backdropFilter: "blur(16px)",
                          border: "1px solid rgba(255, 255, 255, 0.1)",
                          boxShadow: "0 8px 24px rgba(0, 0, 0, 0.3)",
                        }}
                      >
                        <div
                          className="flex items-center justify-between cursor-pointer"
                          onClick={() => setExpandedOldLoan(isExpanded ? null : oldLoan.id)}
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-white text-sm font-mono tracking-tight">
                                {oldLoan.id}
                              </span>
                              <span className="px-2 py-0.5 rounded-full text-[9px] font-extrabold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                                CLOSED
                              </span>
                            </div>
                            <span className="text-[11px] text-slate-400 mt-0.5 block font-medium">
                              {oldLoan.cycleTag} • Disbursed {oldLoan.disbursedOn}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 text-right">
                            <div>
                              <span className="text-xs font-bold text-white block">
                                {formatINR(oldLoan.principal)}
                              </span>
                              <span className="text-[10px] text-emerald-400 font-semibold block flex items-center justify-end gap-1">
                                <CheckCircle2 className="w-3 h-3 text-emerald-400" /> Fully Repaid
                              </span>
                            </div>
                            {isExpanded ? (
                              <ChevronUp className="w-4 h-4 text-slate-400" />
                            ) : (
                              <ChevronDown className="w-4 h-4 text-slate-400" />
                            )}
                          </div>
                        </div>

                        {/* Expandable Breakdown Details */}
                        {isExpanded && (
                          <div className="mt-3 pt-3 border-t border-white/10 space-y-2 text-xs animate-in fade-in duration-200">
                            <div className="grid grid-cols-2 gap-2">
                              <div className="bg-white/5 p-2.5 rounded-xl border border-white/5">
                                <span className="text-[10px] text-slate-400 block font-medium">Sanctioned Amount</span>
                                <span className="font-bold text-white mt-0.5 block">{formatINR(oldLoan.principal)}</span>
                              </div>
                              <div className="bg-white/5 p-2.5 rounded-xl border border-white/5">
                                <span className="text-[10px] text-slate-400 block font-medium">Total Amount Cleared</span>
                                <span className="font-bold text-emerald-400 mt-0.5 block">{formatINR(oldLoan.totalPayable)}</span>
                              </div>
                              <div className="bg-white/5 p-2.5 rounded-xl border border-white/5">
                                <span className="text-[10px] text-slate-400 block font-medium">Tenure</span>
                                <span className="font-semibold text-slate-200 mt-0.5 block">{oldLoan.tenure}</span>
                              </div>
                              <div className="bg-white/5 p-2.5 rounded-xl border border-white/5">
                                <span className="text-[10px] text-slate-400 block font-medium">Due / Settlement</span>
                                <span className="font-semibold text-slate-200 mt-0.5 block">{oldLoan.dueDate}</span>
                              </div>
                            </div>

                            {/* Old Loan Documents Shortcut */}
                            <div className="pt-2 flex items-center gap-2">
                              <button
                                onClick={() => handleOpenDoc(sanctionLetter, `Sanction Letter - ${oldLoan.id}`)}
                                className="flex-1 py-1.5 px-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-medium text-slate-300 flex items-center justify-center gap-1.5"
                              >
                                <FileText className="w-3 h-3 text-[#D5468E]" />
                                <span>Sanction Letter</span>
                              </button>
                              <button
                                onClick={() => handleOpenDoc(loanAgreement, `Agreement - ${oldLoan.id}`)}
                                className="flex-1 py-1.5 px-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-medium text-slate-300 flex items-center justify-center gap-1.5"
                              >
                                <FileSignature className="w-3 h-3 text-purple-400" />
                                <span>Loan Agreement</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-white/5 border border-white/10 text-center text-xs text-slate-400 font-medium">
                  No previous closed loan records on file.
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Floating Glass Navigation Dock */}
      <MobileNav />

      {/* ========================================================================= */}
      {/* IN-APP DOCUMENT PREVIEW MODAL (100% In-App, Zero Redirection)              */}
      {/* ========================================================================= */}
      {activeDocModal && activeDocModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-md p-2.5 xs:p-3 sm:p-4 pt-12 pb-6 animate-in fade-in duration-200">
          <div
            className="w-full max-w-md rounded-3xl overflow-hidden shadow-2xl border flex flex-col h-[85vh] max-h-[760px] animate-in zoom-in-95 duration-200"
            style={{
              background: "#160C2A",
              borderColor: "rgba(213, 70, 142, 0.35)",
              boxShadow: "0 25px 60px rgba(0,0,0,0.85)",
            }}
          >
            {/* Modal Header */}
            <div className="p-3.5 px-4 border-b border-white/10 flex items-center justify-between bg-white/[0.03]">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-[#D5468E] to-[#7E22CE] text-white flex items-center justify-center flex-shrink-0 shadow-md">
                  <FileText className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h3 className="font-bold text-white text-sm truncate">{activeDocModal.title}</h3>
                    <span className="text-[9px] font-bold text-emerald-400 bg-emerald-500/15 px-1.5 py-0.5 rounded border border-emerald-500/25">
                      OFFICIAL
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-400 block font-mono truncate">
                    {activeDocModal.fileName}
                  </span>
                </div>
              </div>

              <button
                onClick={() => {
                  if (activeDocModal.blobUrl) {
                    URL.revokeObjectURL(activeDocModal.blobUrl);
                  }
                  setActiveDocModal(null);
                }}
                className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Document In-App Preview Area */}
            <div className="flex-1 p-2 sm:p-3 overflow-hidden flex flex-col bg-[#0B0517]">
              {activeDocModal.loading ? (
                <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-3">
                  <RefreshCw className="w-8 h-8 text-[#D5468E] animate-spin" />
                  <p className="text-xs font-semibold text-slate-200">
                    Loading authentic document from vault...
                  </p>
                  <p className="text-[10px] text-slate-400">
                    Rendering inside FriendlySalary App
                  </p>
                </div>
              ) : (
                <div className="flex-1 w-full h-full rounded-2xl overflow-y-auto no-scrollbar bg-[#120924] p-1 border border-white/10 flex flex-col items-center">
                  {/* Canvas container for PDF.js page rendering */}
                  <div id="pdf-canvas-viewer" className="w-full flex flex-col items-center space-y-3" />

                  {/* Fallback embed if canvas is not rendered yet */}
                  {activeDocModal.blobUrl && (
                    <object
                      data={activeDocModal.blobUrl}
                      type="application/pdf"
                      className="w-full h-full min-h-[440px] rounded-xl"
                      id="pdf-backup-object"
                    >
                      <iframe
                        src={activeDocModal.blobUrl}
                        className="w-full h-full min-h-[440px] border-0"
                        title={activeDocModal.title}
                      />
                    </object>
                  )}

                  {!activeDocModal.blobUrl && !activeDocModal.loading && (
                    <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-3">
                      <FileText className="w-10 h-10 text-slate-500" />
                      <p className="text-xs font-semibold text-white">Document Stream Ready</p>
                      <p className="text-[11px] text-slate-400 max-w-xs">
                        Tap download below to save the official PDF directly to your device.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Modal Footer with Direct In-App Download */}
            <div className="p-3 px-4 border-t border-white/10 bg-white/[0.02] flex items-center gap-2">
              <button
                onClick={handleDownloadDoc}
                className="flex-1 py-2.5 px-4 rounded-xl font-bold text-xs text-white flex items-center justify-center gap-2 transition-all active:scale-95 shadow-md"
                style={{
                  background: "linear-gradient(135deg, #D5468E 0%, #7E22CE 100%)",
                }}
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download PDF File</span>
              </button>

              <button
                onClick={() => {
                  if (activeDocModal.blobUrl) {
                    URL.revokeObjectURL(activeDocModal.blobUrl);
                  }
                  setActiveDocModal(null);
                }}
                className="py-2.5 px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-semibold text-slate-300"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
