import React, { createContext, useContext, useState, useEffect, ReactNode } from "react";
import authService, { ManagerUser, LoginResponse } from "../services/authService";

interface AuthContextType {
  user: ManagerUser | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (identifier: string, password: string, otp?: string) => Promise<LoginResponse>;
  logout: () => void;
  updateUser: (user: ManagerUser) => void;
  refreshProfile: () => Promise<ManagerUser | null>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<ManagerUser | null>(() => authService.getCurrentUser());
  const [token, setToken] = useState<string | null>(() => authService.getToken());
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const isAuthenticated = Boolean(token && user);

  // Verify authentication session on app start
  useEffect(() => {
    let isMounted = true;

    async function checkAuth() {
      const storedToken = authService.getToken();
      if (!storedToken) {
        if (isMounted) {
          setUser(null);
          setToken(null);
          setIsLoading(false);
        }
        return;
      }

      try {
        const freshUser = await authService.getProfile();
        if (isMounted) {
          if (freshUser) {
            setUser(freshUser);
            setToken(storedToken);
          } else {
            // Token expired or invalid
            authService.logout();
            setUser(null);
            setToken(null);
          }
        }
      } catch (e) {
        console.warn("[AuthContext checkAuth error]:", e);
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    checkAuth();

    return () => {
      isMounted = false;
    };
  }, []);

  const login = async (identifier: string, password: string, otp?: string): Promise<LoginResponse> => {
    setIsLoading(true);
    try {
      const result = await authService.login(identifier, password, otp);
      if (result.success && result.token && result.admin) {
        setToken(result.token);
        setUser(result.admin);
      }
      return result;
    } finally {
      setIsLoading(false);
    }
  };

  const logout = () => {
    authService.logout();
    setUser(null);
    setToken(null);
  };

  const updateUser = (updatedUser: ManagerUser) => {
    setUser(updatedUser);
    localStorage.setItem("friendly_salary_manager_user", JSON.stringify(updatedUser));
  };

  const refreshProfile = async (): Promise<ManagerUser | null> => {
    const profile = await authService.getProfile();
    if (profile) {
      setUser(profile);
    }
    return profile;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated,
        isLoading,
        login,
        logout,
        updateUser,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}

export default AuthContext;
