import React from "react";
import { SimpleGridTab } from "./SimpleGridTab";

interface Props {
  loan?: any;
  onReload?: () => void;
}

export function CamSubTab({ loan }: Props) {
  // A to Z details sourced directly from cam_details table
  const cam = loan?.cam_details || {};
  const camJson = cam?.camData || {};

  const cibilScore = cam?.cibil_score ?? camJson?.cibilScore ?? loan?.cibil_score ?? "—";
  const product = cam?.product ?? camJson?.product ?? (loan?.cam_id ? "Flex Day" : "—");
  const runningOtherLoans = cam?.running_other_payday_loan ?? camJson?.runningOtherPaydayLoan ?? "—";
  const delayInOtherLoans = cam?.delay_in_other_loans ?? camJson?.delayInOtherLoans ?? "—";
  const jobStability = cam?.job_stability ?? camJson?.jobStability ?? "—";
  const cityCategory = cam?.city_category ?? camJson?.cityCategory ?? "—";

  const salaryCreditDate1 = cam?.salary_credit_date_1 ?? camJson?.salaryCreditDate1 ?? "—";
  const salaryCreditAmount1 = cam?.salary_credit_amount_1 ?? camJson?.salaryCreditAmount1 ?? "—";

  const salaryCreditDate2 = cam?.salary_credit_date_2 ?? camJson?.salaryCreditDate2 ?? "—";
  const salaryCreditAmount2 = cam?.salary_credit_amount_2 ?? camJson?.salaryCreditAmount2 ?? "—";

  const nextPayDate = cam?.next_pay_date ?? camJson?.nextPayDate ?? "—";
  const avgMedianSalary = cam?.avg_median_salary ?? camJson?.avgMedianSalary ?? "—";

  const salaryVariance = cam?.salary_variance ?? camJson?.salaryVariance ?? "—";
  const salaryOnTime = cam?.salary_on_time ?? camJson?.salaryOnTime ?? "—";

  const appraisedSalary = cam?.appraised_salary ?? camJson?.appraisedSalary ?? "—";
  const appraisedObligations = cam?.appraised_obligations ?? camJson?.appraisedObligations ?? "N/A";

  const borrowerAge = cam?.borrower_age ?? camJson?.borrowerAge ?? (loan?.dob ? "—" : "—");
  const endUse = cam?.end_use ?? camJson?.endUse ?? (loan?.purpose ? String(loan.purpose).toUpperCase() : "PERSONAL");

  const eligibleForPercent = cam?.eligible_for_percent ?? camJson?.eligibleForPercent ?? "—";
  const eligibleLoan = cam?.eligible_loan ?? camJson?.eligibleLoan ?? "—";

  const loanApplied = cam?.loan_amount ?? camJson?.loanApplied ?? loan?.loanAmount ?? "—";
  const loanRecommended = cam?.loan_recommended ?? cam?.loan_approved ?? camJson?.loanRecommended ?? "—";

  const finalFoir = cam?.final_foir_percent ?? camJson?.finalFoirPercent ?? "—";
  const foirEnhancedBy = cam?.foir_enhanced_by_percent ?? camJson?.foirEnhancedByPercent ?? "—";

  const adminFee = cam?.admin_fee ?? cam?.processing_fee ?? camJson?.adminFee ?? "—";
  const roi = cam?.roi_percent ?? cam?.roi_daily_percent ?? camJson?.roiPercent ?? "1% / day";

  const netDisAmount = cam?.net_disbursed_amount ?? camJson?.netDisAmount ?? camJson?.disburseAmount ?? "—";
  const repayAmount = cam?.total_amount_payable ?? camJson?.totalAmountPayable ?? camJson?.repayAmount ?? "—";

  const penalRoi = cam?.penal_roi ?? camJson?.penalRoi ?? "2% / day (Post Due Date)";
  const riskProfile = cam?.risk_profile ?? camJson?.riskProfile ?? "—";

  const disbursalDate = cam?.disbursal_date ?? camJson?.disbursalDate ?? loan?.appliedOn ?? loan?.receivedOn ?? "—";
  const repayDate = cam?.repay_date ?? camJson?.repayDate ?? "—";

  const remark = cam?.remark ?? camJson?.remark ?? "—";

  const rows = [
    [{ label: "CIBIL Score", value: String(cibilScore || "—") }, { label: "Product", value: String(product || "—") }],
    [{ label: "Running other Payday loan", value: String(runningOtherLoans || "—") }, { label: "Delay in other loans in last 30 days", value: String(delayInOtherLoans || "—") }],
    [{ label: "Job stability", value: String(jobStability || "—") }, { label: "City category", value: String(cityCategory || "—") }],
    [{ label: "Salary Credit Date", value: String(salaryCreditDate1 || "—") }, { label: "Salary Credit Amount", value: String(salaryCreditAmount1 || "—") }],
    [{ label: "Salary Credit Date", value: String(salaryCreditDate2 || "—") }, { label: "Salary Credit Amount", value: String(salaryCreditAmount2 || "—") }],
    [{ label: "Next Pay Date", value: String(nextPayDate || "—") }, { label: "Avg. Median salary (Rs)", value: String(avgMedianSalary || "—") }],
    [{ label: "Salary Variance", value: String(salaryVariance || "—") }, { label: "Salary on Time", value: String(salaryOnTime || "—") }],
    [{ label: "Appraised Salary (Rs)", value: String(appraisedSalary || "—") }, { label: "Appraised Obligations (Rs)", value: String(appraisedObligations || "—") }],
    [{ label: "Borrower Age (years)", value: String(borrowerAge || "—") }, { label: "End Use", value: String(endUse || "—") }],
    [{ label: "Eligible FOR %", value: String(eligibleForPercent || "—") }, { label: "Eligible Loan", value: String(eligibleLoan || "—") }],
    [{ label: "Loan Applied (Rs)", value: String(loanApplied || "—") }, { label: "Loan Recommended (Rs.)", value: String(loanRecommended || "—") }],
    [{ label: "Final FOIR %", value: String(finalFoir || "—") }, { label: "FOIR ENHANCED BY %", value: String(foirEnhancedBy || "—") }],
    [{ label: "Admin Fee (Rs.)", value: String(adminFee || "—") }, { label: "Daily ROI", value: String(roi || "1% / day") }],
    [{ label: "Net Dis. Amount (Rs.)", value: String(netDisAmount || "—") }, { label: "Repay Amount (Rs.)", value: String(repayAmount || "—") }],
    [{ label: "Overdue Penal ROI", value: String(penalRoi || "2% / day (Post Due Date)") }, { label: "Risk Profile", value: String(riskProfile || "—") }],
    [{ label: "Disbursal Date", value: String(disbursalDate || "—") }, { label: "Repay Date", value: String(repayDate || "—") }],
    [{ label: "Remark", value: String(remark || "—") }, { label: "", value: "" }],
  ];

  return <SimpleGridTab rows={rows} />;
}
