// Format number as Indian Rupee
export const formatINR = (amount: number): string => {
  return `₹${amount.toLocaleString('en-IN')}`;
};

// Calculate daily interest for Indian short-term loans
export const calculateDailyInterest = (principal: number, days: number, dailyRate: number): number => {
  return principal * (dailyRate / 100) * days;
};

// Calculate total repayment amount
export const calculateTotalAmount = (principal: number, days: number, dailyRate: number): number => {
  const interest = calculateDailyInterest(principal, days, dailyRate);
  return principal + interest;
};

// Get interest rate based on duration
export const getInterestRateByDuration = (days: number): number => {
  switch (days) {
    case 7:
      return 1.5; // 1.5% per day
    case 15:
      return 2.0; // 2% per day
    case 30:
      return 2.5; // 2.5% per day
    case 45:
      return 3.0; // 3% per day
    default:
      return 2.5;
  }
};

// Calculate credit score based on payment history
export const calculateCreditScoreImpact = (
  loanAmount: number,
  paidOnTime: boolean,
  completedFully: boolean
): number => {
  let impact = 0;
  
  if (completedFully) {
    impact += 15;
  } else if (paidOnTime) {
    impact += 5;
  } else {
    impact -= 10;
  }
  
  // Larger loans have more impact
  if (loanAmount > 50000) {
    impact += 5;
  }
  
  return impact;
};

// Calculate loan eligibility based on income and credit score
export const calculateEligibility = (
  monthlyIncome: number,
  creditScore: number,
  existingLoans: number
): {
  eligible: boolean;
  maxAmount: number;
  reason?: string;
} => {
  if (creditScore < 500) {
    return {
      eligible: false,
      maxAmount: 0,
      reason: 'Credit score too low. Minimum required: 500',
    };
  }
  
  if (existingLoans >= 3) {
    return {
      eligible: false,
      maxAmount: 0,
      reason: 'Too many active loans. Please repay existing loans first.',
    };
  }
  
  // Max loan amount is 50% of monthly income
  const maxAmount = Math.floor(monthlyIncome * 0.5);
  
  return {
    eligible: true,
    maxAmount,
  };
};
