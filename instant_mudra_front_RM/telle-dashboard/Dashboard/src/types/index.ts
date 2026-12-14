

export type LoginHistoryEntry = {
  id: string;
  time: string;
  dateKey: string;
  device: string;
  browser: string;
  ip: string;
  location: string;
  status: "SUCCESS" | "FAILED";
  timestamp: number;
  userId?: string;
};


export type UserTableRow = {
  id: string;
  username: string;
  password: string;
  pin: string;
  role: string;
  status: "ACTIVE" | "INACTIVE";
  createdAt: string;
};


export type ProfilePageName = "My Profile" | "Change Password" | "Login History" | "Activity Log" | "Logout";


