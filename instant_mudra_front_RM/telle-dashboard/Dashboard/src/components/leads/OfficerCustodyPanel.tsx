import React from 'react';
import { 
  Users, 
  Headphones, 
  ShieldCheck, 
  Search, 
  Landmark, 
  Receipt, 
  UserCheck, 
  CheckCircle2, 
  Clock, 
  AlertCircle 
} from 'lucide-react';
import { Loan } from '../../app/data';
import { canReassignLeads } from '../../utils/helpers';

interface OfficerCustodyPanelProps {
  loan: Loan;
  onOpenReassign?: () => void;
}

// Global officer ID/Name mapping without hardcoded fallbacks
const cleanStaffName = (val: any) => {
  if (!val) return '';
  let str = String(val).trim();
  if (['null', 'undefined', '0', 'none'].includes(str.toLowerCase())) return '';
  // Strip prefixes like "Credit Manager:", "Credit Officer:", "RM:"
  str = str.replace(/^(Credit Manager|Credit Officer|CM|RM|FCU Officer|FCU|Officer):\s*/i, '').trim();
  // Strip bracketed suffixes like (Collection), (Accounts), (FCU), (Telecaller), (Admin), (Credit)
  str = str.replace(/\s*\((Collection|Accounts|FCU|Telecaller|RM|Staff|Admin|Credit)\)/gi, '').trim();
  return str;
};

const resolveOfficerName = (val: any) => {
  if (!val) return null;
  const str = String(val).trim();
  if (['null', 'undefined', '', '0', 'unassigned', 'none'].includes(str.toLowerCase())) return null;
  const id = parseInt(str, 10);
  if (id === 18) return 'Siwani';
  if (id === 3) return 'Anmol Verma';
  if (id === 5) return 'Himanshu';
  if (id === 16) return 'Lakshay';
  if (id === 17) return 'Chandan';
  if (id === 11) return 'AMAN JANGHU';
  if (id === 4) return 'Saniya Khan';
  if (id === 6) return 'Akansha';
  if (id === 8) return 'AMAN JANGHU';
  if (id === 19) return 'Tannu';
  if (id === 7) return 'Puneet rohilla';
  if (id === 26) return 'AMAN fcu1';
  if (id === 9) return 'Charanjeet';
  if (id === 27) return 'AMAN account';
  if (id === 29) return 'Piyush Pandey';
  if (id === 30) return 'Shubham Gupta';
  if (id === 20) return 'Collection Manager';
  if (isNaN(Number(str))) return cleanStaffName(str);
  return null;
};

export const OfficerCustodyPanel: React.FC<OfficerCustodyPanelProps> = ({ loan, onOpenReassign }) => {
  const officers = loan.officers || {};
  const rawStatus = String(loan.status || '').toUpperCase();
  const isDisbursed = ['DISBURSED', 'ACTIVE', 'CLOSED', 'REPAID', 'SENT_TO_ACCOUNTS', 'DISBURSEMENT_IN_PROCESS'].includes(rawStatus);

  // 1. RM / Telecaller - Strictly real RM/Telecaller staff (never cross-role leakage into Credit/Accounts)
  let rmRaw = officers.rm || loan.rm_name || (loan as any).telecaller_name || (loan as any).assigned_agent_name || loan.rm;
  if (!rmRaw || rmRaw === 'Unassigned' || /^\d+$/.test(String(rmRaw).trim())) {
    const fallbackRm = (loan as any).assigned_agent_name || loan.rm;
    rmRaw = fallbackRm && isNaN(Number(fallbackRm)) ? fallbackRm : 'Unassigned';
  }
  const rmName = cleanStaffName(rmRaw) || 'Unassigned';

  // 2. Credit Officer - Strictly real assigned staff or 'Unassigned'
  let creditRaw = loan.credit_officer_name || officers.credit || (loan as any).credit_assigned_name;
  if (!creditRaw || creditRaw === 'Unassigned') {
    creditRaw = resolveOfficerName(
      (loan as any).credit_assigned_to ||
      (loan as any).credit_manager_id ||
      (loan as any).creditAssignedTo ||
      (loan as any).creditManagerId ||
      (loan as any).reviewed_by
    );
  }
  if (!creditRaw || creditRaw === 'Unassigned') {
    if ((loan as any).reviewed_by) {
      creditRaw = cleanStaffName((loan as any).reviewed_by);
    }
  }
  const creditName = cleanStaffName(creditRaw) || 'Unassigned';

  // 3. Sanction Officer - Strictly real assigned staff or 'Unassigned'
  let sanctionRaw = (loan as any).sanction_officer_name || (loan as any).sanction_officer || loan.fcu_officer_name || officers.fcu || (loan as any).fi_assigned_name || (loan as any).FC_agent;
  if (!sanctionRaw || sanctionRaw === 'Unassigned') {
    sanctionRaw = resolveOfficerName((loan as any).sanction_assigned_to || (loan as any).fi_assigned_to || (loan as any).fiAssignedTo);
  }
  const sanctionName = cleanStaffName(sanctionRaw) || 'Unassigned';

  // 4. Accounts Desk
  let accountsRaw = officers.accounts || loan.accounts_officer_name;
  if (isDisbursed) {
    accountsRaw = cleanStaffName(accountsRaw) || 'Accounts Desk (Disbursed)';
  } else {
    accountsRaw = 'Pending Disbursal';
  }
  const accountsName = cleanStaffName(accountsRaw);

  // 5. Collection Desk - Strictly real assigned staff or 'Unassigned'
  let collectionRaw = loan.collection_officer_name || officers.collection || (loan as any).collection_agent;
  if (!collectionRaw || collectionRaw === 'Standard Queue' || collectionRaw === 'Unassigned') {
    collectionRaw = resolveOfficerName(
      (loan as any).collection_agent_id ||
      (loan as any).collection_assigned_to ||
      (loan as any).collection_agent
    );
  }
  const collectionName = cleanStaffName(collectionRaw) || 'Unassigned';

  const officerCards = [
    {
      role: 'RM DESK',
      title: 'Relationship Manager',
      name: rmName,
      icon: <Headphones size={15} className="text-indigo-600" />,
      badgeColor: 'bg-indigo-50 text-indigo-700 border-indigo-200/80',
      avatarBg: 'bg-gradient-to-br from-indigo-500 to-blue-600 text-white',
      dept: 'Front Desk / RM',
      action: (canReassignLeads() && onOpenReassign) ? (
        <button
          type="button"
          onClick={onOpenReassign}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-black shadow-xs hover:-translate-y-0.5 active:scale-95 transition-all cursor-pointer"
          title="Internally reassign this lead to another Telecaller"
        >
          <UserCheck size={11} />
          <span>Reassign</span>
        </button>
      ) : null,
      status: rmName !== 'Unassigned' ? 'Assigned' : 'Unassigned',
      statusColor: rmName !== 'Unassigned' ? 'text-emerald-700 bg-emerald-50 border-emerald-200' : 'text-stone-500 bg-stone-100 border-stone-200'
    },
    {
      role: 'CREDIT DESK',
      title: 'Credit Manager',
      name: creditName,
      icon: <ShieldCheck size={15} className="text-purple-600" />,
      badgeColor: 'bg-purple-50 text-purple-700 border-purple-200/80',
      avatarBg: 'bg-gradient-to-br from-purple-500 to-indigo-600 text-white',
      dept: 'Risk & CAM Desk',
      action: null,
      status: creditName !== 'Unassigned' ? 'Assigned' : 'Unassigned',
      statusColor: creditName !== 'Unassigned' ? 'text-purple-700 bg-purple-50 border-purple-200' : 'text-stone-500 bg-stone-100 border-stone-200'
    },
    {
      role: 'SANCTION DESK',
      title: 'Sanction Officer',
      name: sanctionName,
      icon: <Search size={15} className="text-amber-600" />,
      badgeColor: 'bg-amber-50 text-amber-700 border-amber-200/80',
      avatarBg: 'bg-gradient-to-br from-amber-500 to-orange-600 text-white',
      dept: 'Sanction & CAM Desk',
      action: null,
      status: sanctionName !== 'Unassigned' ? 'Assigned' : 'Unassigned',
      statusColor: sanctionName !== 'Unassigned' ? 'text-amber-700 bg-amber-50 border-amber-200' : 'text-stone-500 bg-stone-100 border-stone-200'
    },
    {
      role: 'ACCOUNTS',
      title: 'Accounts Desk',
      name: accountsName,
      icon: <Landmark size={15} className="text-emerald-600" />,
      badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
      avatarBg: 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white',
      dept: 'Disbursal & Treasury',
      action: null,
      status: isDisbursed ? 'Disbursed' : 'Pending Disbursal',
      statusColor: isDisbursed ? 'text-emerald-700 bg-emerald-50 border-emerald-200' : 'text-stone-500 bg-stone-100 border-stone-200'
    },
    {
      role: 'COLLECTION',
      title: 'Collection Agent',
      name: collectionName,
      icon: <Receipt size={15} className="text-rose-600" />,
      badgeColor: 'bg-teal-50 text-teal-700 border-teal-200/80',
      avatarBg: 'bg-gradient-to-br from-teal-600 to-emerald-700 text-white',
      dept: 'Portfolio Recovery',
      action: null,
      status: collectionName !== 'Unassigned' ? 'Allocated' : 'Unassigned',
      statusColor: collectionName !== 'Unassigned' ? 'text-emerald-700 bg-emerald-50 border-emerald-200' : 'text-stone-500 bg-stone-100 border-stone-200'
    }
  ];

  return (
    <div className="rounded-2xl border border-[#e8e3da]/90 bg-white/95 p-4 md:p-5 shadow-[0_2px_12px_-3px_rgba(40,30,20,0.04)] backdrop-blur-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-[#e8e3da]/70">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-xl bg-gradient-to-tr from-indigo-600 to-blue-600 flex items-center justify-center text-white shadow-xs">
            <Users size={16} />
          </div>
          <div>
            <h3 className="text-sm font-black text-stone-900 tracking-tight flex items-center gap-2">
              Lead Officer Custody Desk
              <span className="rounded-full bg-indigo-50 border border-indigo-200/80 text-indigo-700 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider">
                5 Departments
              </span>
            </h3>
            <p className="text-[11px] text-stone-500 font-medium">
              Dedicated staff handling RM, Underwriting, Sanction Desk, Disbursal Accounts, and Collections
            </p>
          </div>
        </div>
      </div>

      <div className="mt-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {officerCards.map((card, idx) => (
          <div
            key={idx}
            className="flex flex-col justify-between rounded-xl border border-[#e8e3da]/80 bg-[#fcfbf9] hover:bg-white p-3 hover:border-stone-300 hover:shadow-xs transition-all duration-200 group"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider border ${card.badgeColor}`}>
                  {card.icon}
                  <span>{card.role}</span>
                </span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${card.statusColor}`}>
                  {card.status}
                </span>
              </div>

              <div className="mt-2.5 flex items-center gap-2.5">
                <div className={`h-9 w-9 rounded-xl flex items-center justify-center text-xs font-black shadow-2xs shrink-0 ${card.avatarBg}`}>
                  {card.name.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-extrabold text-stone-900 truncate group-hover:text-indigo-600 transition-colors" title={card.name}>
                    {card.name}
                  </p>
                  <p className="text-[10px] text-stone-500 truncate font-medium">
                    {card.dept}
                  </p>
                </div>
              </div>
            </div>

            {card.action && (
              <div className="mt-3 pt-2.5 border-t border-[#e8e3da]/60 flex items-center justify-end">
                {card.action}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
