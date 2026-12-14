import React, { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { MisSidebar } from './MisSidebar';

export interface MisLayoutContextType {
  collapsed: boolean;
  setCollapsed: React.Dispatch<React.SetStateAction<boolean>>;
  toggleSidebar: () => void;
}

export const MisLayout: React.FC = () => {
  const [collapsed, setCollapsed] = useState(false);

  const toggleSidebar = () => {
    setCollapsed((prev) => !prev);
  };

  return (
    <div className="mis-app-container">
      <MisSidebar collapsed={collapsed} onToggle={toggleSidebar} />
      <div className="mis-main">
        <Outlet context={{ collapsed, setCollapsed, toggleSidebar }} />
      </div>
    </div>
  );
};

export default MisLayout;
