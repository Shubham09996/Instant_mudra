import React from "react";
import logoWhite from "../../assets/friendlysalary-logo.png";
import logoDark from "../../assets/friendlysalary-logo-darktext.png";

export function FriendlySalaryLogo({
  small = false,
  lightMode = false,
  className = ""
}: {
  small?: boolean;
  lightMode?: boolean;
  className?: string;
}) {
  const logoSrc = lightMode ? logoDark : logoWhite;

  return (
    <div className={`flex items-center select-none ${className}`}>
      <img
        src={logoSrc}
        alt="Friendly Salary"
        className="w-auto object-contain transition-all"
        style={{
          maxHeight: small ? '28px' : '38px',
          maxWidth: small ? '140px' : '190px',
          display: 'block',
          filter: lightMode ? undefined : 'drop-shadow(0 2px 6px rgba(0,0,0,0.3))'
        }}
        onError={(e) => {
          e.currentTarget.style.display = "none";
          const parent = e.currentTarget.parentElement;
          if (parent && !parent.querySelector(".fallback-badge")) {
            const fallback = document.createElement("div");
            fallback.className = "fallback-badge h-7 px-3 rounded-lg bg-teal-600/30 border border-teal-500/30 flex items-center justify-center font-extrabold text-white text-xs shadow-xs";
            fallback.innerText = "Friendly Salary";
            parent.appendChild(fallback);
          }
        }}
      />
    </div>
  );
}

export default FriendlySalaryLogo;
