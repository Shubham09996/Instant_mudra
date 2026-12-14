export function formatDocumentType(rawType?: string, fileName?: string): string {
  const t = (rawType || '').trim();
  const f = (fileName || '').trim();
  const combined = `${t} ${f}`.toLowerCase();

  // 1. Aadhaar variants
  if (combined.includes('aadhaar_photo') || combined.includes('aadhar_photo') || combined.includes('uidai_photo')) {
    return 'Aadhaar Photo (UIDAI)';
  }
  if (
    combined.includes('aadhaar_card_front') ||
    combined.includes('aadhaar_front') ||
    combined.includes('aadhar_front') ||
    combined.includes('aadhar_card_front') ||
    combined.includes('aadhaar front') ||
    combined.includes('aadhar front') ||
    ((combined.includes('aadhaar') || combined.includes('aadhar')) && combined.includes('front'))
  ) {
    return 'Aadhaar Card Front';
  }
  if (
    combined.includes('aadhaar_card_back') ||
    combined.includes('aadhaar_back') ||
    combined.includes('aadhar_back') ||
    combined.includes('aadhar_card_back') ||
    combined.includes('aadhaar back') ||
    combined.includes('aadhar back') ||
    ((combined.includes('aadhaar') || combined.includes('aadhar')) && combined.includes('back'))
  ) {
    return 'Aadhaar Card Back';
  }
  if (combined.includes('aadhaar_card') || combined.includes('aadhar_card') || combined.includes('aadhaar') || combined.includes('aadhar')) {
    return 'Aadhaar Card';
  }

  // 2. PAN Card
  if (combined.includes('pan_card') || combined.includes('pancard') || (combined.includes('pan') && !combined.includes('company') && !combined.includes('panel'))) {
    return 'PAN Card';
  }

  // 3. Driving License
  if (
    combined.includes('driving_license') ||
    combined.includes('driving_licence') ||
    combined.includes('driving-license') ||
    combined.includes('driving-licence') ||
    combined.includes('drivinglicense') ||
    combined.includes('drivinglicence') ||
    combined.includes('driving') ||
    combined.includes('license') ||
    combined.includes('licence') ||
    combined.includes('_dl_') ||
    combined.includes('_dl.') ||
    combined.includes('dl_front') ||
    combined.includes('dl_back')
  ) {
    return 'Driving License';
  }

  // 4. Passport
  if (combined.includes('passport')) {
    return 'Passport';
  }

  // 5. Voter ID Card
  if (
    combined.includes('voter_id') ||
    combined.includes('voter_card') ||
    combined.includes('votercard') ||
    combined.includes('voterid') ||
    combined.includes('voter') ||
    combined.includes('epic')
  ) {
    return 'Voter ID';
  }

  // 6. Live Selfie / Photo
  if (combined.includes('reloan_selfie') || combined.includes('reloan_live_selfie')) {
    return 'Reloan Live Selfie / Photo';
  }
  if (
    combined.includes('selfie') ||
    combined.includes('live_photo') ||
    combined.includes('live_selfie') ||
    combined.includes('face_match') ||
    combined.includes('customer_photo') ||
    combined.includes('user_photo')
  ) {
    return 'Customer Live Selfie';
  }

  // 7. Salary Slips / Payslips
  if (combined.includes('latest_month') || combined.includes('latest_salary') || combined.includes('salary_slip_1') || combined.includes('payslip_1')) {
    return 'Salary Slip (Latest Month)';
  }
  if (combined.includes('previous_month') || combined.includes('salary_slip_2') || combined.includes('payslip_2')) {
    return 'Salary Slip (Previous Month)';
  }
  if (combined.includes('salary_slip_3') || combined.includes('payslip_3')) {
    return 'Salary Slip (3rd Month)';
  }
  if (combined.includes('salary_slip') || combined.includes('salaryslip') || combined.includes('payslip') || combined.includes('pay_slip')) {
    return 'Salary Slip';
  }
  if (combined.includes('salary_certificate') || combined.includes('salarycertificate')) {
    return 'Salary Certificate';
  }

  // 8. Bank Statements
  if (combined.includes('bank_statement') || combined.includes('bankstatement') || combined.includes('statement')) {
    return 'Bank Account Statement (6 Months)';
  }

  // 9. Form 16 / ITR
  if (combined.includes('form_16') || combined.includes('form16')) {
    return 'Form 16 (Income Tax)';
  }
  if (combined.includes('itr') || combined.includes('income_tax')) {
    return 'ITR Acknowledgement';
  }

  // 10. Employment / Office IDs
  if (combined.includes('company_id') || combined.includes('office_id') || combined.includes('employee_id') || combined.includes('work_id')) {
    return 'Corporate Employee ID Card';
  }
  if (combined.includes('appointment_letter') || combined.includes('joining_letter') || combined.includes('offer_letter')) {
    return 'Employment / Offer Letter';
  }

  // 11. Utility / Address Proof
  if (combined.includes('electricity') || combined.includes('power_bill')) {
    return 'Electricity Utility Bill';
  }
  if (combined.includes('water_bill') || combined.includes('gas_bill')) {
    return 'Utility Bill (Water/Gas)';
  }
  if (combined.includes('rental') || combined.includes('rent_agreement')) {
    return 'Registered Rent Agreement';
  }

  // 12. Cheque
  if (combined.includes('cheque') || combined.includes('cancelled_cheque')) {
    return 'Cancelled Cheque';
  }

  // 13. Sanction Letter
  if (combined.includes('sanction') || combined.includes('loan_agreement')) {
    return 'Loan Sanction Letter';
  }

  // 14. Fallback formatting
  if (t) {
    return t.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
  }
  return 'Customer Document';
}
